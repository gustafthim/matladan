//! Cloudflare Workers glue: routing, CORS, the KV cache and the calls to Tiny Plates and Primat.

use worker::{
    Context, Env, Fetch, Headers, KvStore, Method, Request, RequestInit, Response, Result,
    console_error, event,
};

use crate::cors::allowed_origin;
use crate::errors::{ApiError, Source};
use crate::primat::{self, OFFERS_TTL_SECONDS, OffersQuery, STORES_CACHE_KEY, STORES_TTL_SECONDS};
use crate::query::RecipeQuery;
use crate::recipes::{PantryName, RecipesResponse, to_recipe};
use crate::tinyplates::{
    self, pantry_terms, pantry_url, parse_pantry, parse_resolved, resolve_url, unresolved,
};
use crate::upstream::{UpstreamError, classify_failure};

/// Tiny Plates asks for a TTL on cached recipes; a pantry is a list of names, so a week loses nothing.
const RECIPES_TTL_SECONDS: u64 = 7 * 24 * 60 * 60;
/// Recipes whose pantry Tiny Plates couldn't resolve to ids, so recipes and offers were matched by name
/// only: kept an hour, so the next visit tries the ids again.
const UNRESOLVED_TTL_SECONDS: u64 = 60 * 60;
/// Holds the recipe ideas and the Primat bodies (the name predates Primat; renaming it would make a new namespace).
const CACHE_BINDING: &str = "RECIPE_CACHE";
const JSON: &str = "application/json; charset=utf-8";

type Outcome<T> = std::result::Result<T, ApiError>;

#[event(fetch)]
async fn fetch(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let origin = req.headers().get("Origin")?;
    let allowed = var_or(&env, "ALLOWED_ORIGINS", "");
    let cors_origin = allowed_origin(origin.as_deref(), &allowed).map(str::to_owned);

    let response = route(req, &env, cors_origin.is_some()).await?;
    with_cors(response, cors_origin.as_deref())
}

async fn route(req: Request, env: &Env, origin_allowed: bool) -> Result<Response> {
    match (req.method(), req.path().as_str()) {
        (Method::Options, _) => Ok(Response::empty()?.with_status(204)),
        (Method::Get, "/recipes") => recipes(&req, env).await,
        (Method::Get, "/stores" | "/offers") if !origin_allowed => {
            error_response(ApiError::origin_not_allowed())
        }
        (Method::Get, "/stores") => stores(env).await,
        (Method::Get, "/offers") => offers(&req, env).await,
        (Method::Get, "/health") => Response::ok("ok"),
        _ => error_response(ApiError::not_found()),
    }
}

async fn recipes(req: &Request, env: &Env) -> Result<Response> {
    let query = match RecipeQuery::parse(req.url()?.query_pairs()) {
        Ok(query) => query,
        Err(error) => return error_response(error.into()),
    };
    let body = load_recipes(&query, env).await?;
    json_response(body, "public, max-age=3600")
}

/// The cached response when there is one; otherwise the pantry's ids and then its recipes from Tiny
/// Plates (two calls), cached on success. /pantry matches only canonical ids and whole canonical names,
/// so a store's product name ("kotlett benfri") finds recipes once it is resolved to its id. The body is cached as sent, so a hit costs no parsing.
async fn load_recipes(query: &RecipeQuery, env: &Env) -> Result<Outcome<String>> {
    let cache = env.kv(CACHE_BINDING)?;
    let key = query.cache_key();
    match cache.get(&key).text().await {
        Ok(Some(body)) => return Ok(Ok(body)),
        Ok(None) => {}
        Err(error) => console_error!("KV-läsning av {key} misslyckades: {error}"),
    }

    let Some(api_key) = secret(env, "TINYPLATES_API_KEY") else {
        return Ok(Err(ApiError::not_configured(Source::Recipes)));
    };
    let base_url = var_or(env, "TINYPLATES_BASE_URL", tinyplates::DEFAULT_BASE_URL);
    let (pantry, ttl) = match resolve_pantry(&base_url, &query.ingredients, &api_key).await? {
        Some(pantry) => (pantry, RECIPES_TTL_SECONDS),
        None => (unresolved(&query.ingredients), UNRESOLVED_TTL_SECONDS),
    };

    let fetched = get_upstream(&pantry_url(&base_url, &pantry_terms(&pantry)), &api_key).await?;
    let found = match fetched.and_then(|body| parse_pantry(&body)) {
        Ok(found) => found,
        Err(error) => return Ok(Err(ApiError::upstream(Source::Recipes, error))),
    };
    let recipes = found
        .into_iter()
        .map(|recipe| to_recipe(recipe, &pantry))
        .collect();
    let body = serde_json::to_string(&RecipesResponse { recipes })?;

    if let Err(error) = store(&cache, &key, body.as_str(), ttl).await {
        console_error!("KV-skrivning av {key} misslyckades: {error}");
    }
    Ok(Ok(body))
}

/// The pantry with Tiny Plates' canonical ids, or None when the lookup failed. A failure is logged and
/// the pantry is sent by name, which finds fewer recipes, so the result is kept only an hour.
async fn resolve_pantry(
    base_url: &str,
    names: &[String],
    api_key: &str,
) -> Result<Option<Vec<PantryName>>> {
    let resolved = get_upstream(&resolve_url(base_url, names), api_key)
        .await?
        .and_then(|body| parse_resolved(&body, names));
    match resolved {
        Ok(pantry) => Ok(Some(pantry)),
        Err(error) => {
            console_error!("Ingrediens-id:n kunde inte hämtas: {error:?}");
            Ok(None)
        }
    }
}

/// Primat's store register, as Primat sent it.
async fn stores(env: &Env) -> Result<Response> {
    let url = primat::stores_url(&primat_base_url(env));
    let body = cached_primat(env, STORES_CACHE_KEY, STORES_TTL_SECONDS, &url).await?;
    json_response(body, "public, max-age=3600")
}

/// One page of one store's campaign rows, as Primat sent it.
async fn offers(req: &Request, env: &Env) -> Result<Response> {
    let query = match OffersQuery::parse(req.url()?.query_pairs()) {
        Ok(query) => query,
        Err(error) => return error_response(error.into()),
    };
    let url = query.url(&primat_base_url(env));
    let body = cached_primat(env, &query.cache_key(), OFFERS_TTL_SECONDS, &url).await?;
    json_response(body, "public, max-age=600")
}

/// The cached body when there is one; otherwise one Primat call, cached on success.
/// A broken cache only costs a Primat call, so its failures are logged, not returned.
async fn cached_primat(env: &Env, key: &str, ttl: u64, url: &str) -> Result<Outcome<String>> {
    let cache = env.kv(CACHE_BINDING)?;
    match cache.get(key).text().await {
        Ok(Some(body)) => return Ok(Ok(body)),
        Ok(None) => {}
        Err(error) => console_error!("KV-läsning av {key} misslyckades: {error}"),
    }

    let Some(api_key) = secret(env, "PRIMAT_API_TOKEN") else {
        return Ok(Err(ApiError::not_configured(Source::Prices)));
    };
    let body = match get_upstream(url, &api_key).await? {
        Ok(body) => body,
        Err(error) => return Ok(Err(ApiError::upstream(Source::Prices, error))),
    };
    if let Err(error) = store(&cache, key, body.as_str(), ttl).await {
        console_error!("KV-skrivning av {key} misslyckades: {error}");
    }
    Ok(Ok(body))
}

/// A GET with the key as a bearer token: the body on 200, the classified failure otherwise.
async fn get_upstream(
    url: &str,
    api_key: &str,
) -> Result<std::result::Result<String, UpstreamError>> {
    let headers = Headers::new();
    headers.set("Authorization", &format!("Bearer {api_key}"))?;
    headers.set("Accept", "application/json")?;
    let mut init = RequestInit::new();
    init.with_headers(headers);

    let mut response = Fetch::Request(Request::new_with_init(url, &init)?)
        .send()
        .await?;
    let status = response.status_code();
    let retry_after = response.headers().get("Retry-After")?;
    let body = response.text().await?;

    if status == 200 {
        return Ok(Ok(body));
    }
    console_error!("{url} svarade {status}: {body}");
    Ok(Err(classify_failure(status, &body, retry_after)))
}

async fn store<T: worker::kv::ToRawKvValue>(
    cache: &KvStore,
    key: &str,
    value: T,
    ttl: u64,
) -> std::result::Result<(), worker::kv::KvError> {
    cache.put(key, value)?.expiration_ttl(ttl).execute().await
}

/// A Worker secret, trimmed: a pasted secret can carry a trailing newline, which no key contains.
fn secret(env: &Env, name: &str) -> Option<String> {
    let value = env.secret(name).ok()?.to_string();
    let value = value.trim();
    (!value.is_empty()).then(|| value.to_owned())
}

fn var_or(env: &Env, name: &str, default: &str) -> String {
    env.var(name)
        .map(|value| value.to_string())
        .unwrap_or_else(|_| default.to_owned())
}

fn primat_base_url(env: &Env) -> String {
    var_or(env, "PRIMAT_BASE_URL", primat::DEFAULT_BASE_URL)
}

fn json_response(body: Outcome<String>, cache_control: &str) -> Result<Response> {
    let body = match body {
        Ok(body) => body,
        Err(error) => return error_response(error),
    };
    let mut response = Response::ok(body)?;
    response.headers_mut().set("Content-Type", JSON)?;
    response.headers_mut().set("Cache-Control", cache_control)?;
    Ok(response)
}

fn error_response(error: ApiError) -> Result<Response> {
    let mut response = Response::ok(error.body())?.with_status(error.status);
    response.headers_mut().set("Content-Type", JSON)?;
    if let Some(retry_after) = &error.retry_after {
        response.headers_mut().set("Retry-After", retry_after)?;
    }
    Ok(response)
}

fn with_cors(mut response: Response, origin: Option<&str>) -> Result<Response> {
    let headers = response.headers_mut();
    headers.set("Vary", "Origin")?;
    if let Some(origin) = origin {
        headers.set("Access-Control-Allow-Origin", origin)?;
        headers.set("Access-Control-Allow-Methods", "GET, OPTIONS")?;
        headers.set("Access-Control-Allow-Headers", "Content-Type")?;
        headers.set("Access-Control-Expose-Headers", "Retry-After")?;
        headers.set("Access-Control-Max-Age", "86400")?;
    }
    Ok(response)
}
