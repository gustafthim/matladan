//! Cloudflare Workers glue: routing, CORS, the KV cache and the Tiny Plates call.

use worker::{
    Context, Env, Fetch, Headers, Method, Request, RequestInit, Response, Result, console_error,
    event,
};

use crate::cors::allowed_origin;
use crate::errors::ApiError;
use crate::ideas::{Idea, PAGE_SIZE, page_of};
use crate::query::RecipeQuery;
use crate::tinyplates::{
    DEFAULT_BASE_URL, UpstreamError, classify_failure, pantry_url, parse_pantry,
};

/// Offers change weekly; Tiny Plates asks for a TTL on cached recipes.
const CACHE_TTL_SECONDS: u64 = 7 * 24 * 60 * 60;
const CACHE_BINDING: &str = "RECIPE_CACHE";

#[event(fetch)]
async fn fetch(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let origin = req.headers().get("Origin")?;
    let allowed = env
        .var("ALLOWED_ORIGINS")
        .map(|v| v.to_string())
        .unwrap_or_default();
    let cors_origin = allowed_origin(origin.as_deref(), &allowed).map(str::to_owned);

    let response = route(req, &env).await?;
    with_cors(response, cors_origin.as_deref())
}

async fn route(req: Request, env: &Env) -> Result<Response> {
    match (req.method(), req.path().as_str()) {
        (Method::Options, _) => Ok(Response::empty()?.with_status(204)),
        (Method::Get, "/recipes") => recipes(&req, env).await,
        (Method::Get, "/health") => Response::ok("ok"),
        _ => error_response(ApiError::not_found()),
    }
}

async fn recipes(req: &Request, env: &Env) -> Result<Response> {
    let url = req.url()?;
    let query = match RecipeQuery::parse(url.query_pairs()) {
        Ok(query) => query,
        Err(error) => return error_response(error.into()),
    };

    let ideas = match load_ideas(&query, env).await? {
        Ok(ideas) => ideas,
        Err(error) => return error_response(error.into()),
    };

    let mut response = Response::from_json(&page_of(&ideas, query.page, PAGE_SIZE))?;
    response
        .headers_mut()
        .set("Cache-Control", "public, max-age=3600")?;
    Ok(response)
}

/// Cached ideas when there are any; otherwise one Tiny Plates call, cached on success.
/// A broken cache only costs a Tiny Plates call, so its failures are logged, not returned.
async fn load_ideas(
    query: &RecipeQuery,
    env: &Env,
) -> Result<std::result::Result<Vec<Idea>, UpstreamError>> {
    let cache = env.kv(CACHE_BINDING)?;
    let key = query.cache_key();

    match cache.get(&key).json::<Vec<Idea>>().await {
        Ok(Some(ideas)) => return Ok(Ok(ideas)),
        Ok(None) => {}
        Err(error) => console_error!("KV-läsning av {key} misslyckades: {error}"),
    }

    let fetched = fetch_pantry(query, env).await?;
    if let Ok(ideas) = &fetched {
        let stored = match cache.put(&key, ideas) {
            Ok(put) => put.expiration_ttl(CACHE_TTL_SECONDS).execute().await,
            Err(error) => Err(error),
        };
        if let Err(error) = stored {
            console_error!("KV-skrivning av {key} misslyckades: {error}");
        }
    }
    Ok(fetched)
}

async fn fetch_pantry(
    query: &RecipeQuery,
    env: &Env,
) -> Result<std::result::Result<Vec<Idea>, UpstreamError>> {
    // A pasted secret can carry a trailing newline, which no key contains.
    let api_key = env
        .secret("TINYPLATES_API_KEY")?
        .to_string()
        .trim()
        .to_owned();
    let base_url = env
        .var("TINYPLATES_BASE_URL")
        .map(|v| v.to_string())
        .unwrap_or_else(|_| DEFAULT_BASE_URL.into());

    let headers = Headers::new();
    headers.set("Authorization", &format!("Bearer {api_key}"))?;
    headers.set("Accept", "application/json")?;
    let mut init = RequestInit::new();
    init.with_headers(headers);

    let request = Request::new_with_init(&pantry_url(&base_url, &query.ingredients), &init)?;
    let mut response = Fetch::Request(request).send().await?;
    let status = response.status_code();
    let retry_after = response.headers().get("Retry-After")?;
    let body = response.text().await?;

    if status == 200 {
        return Ok(parse_pantry(&body));
    }
    console_error!("Tiny Plates /pantry svarade {status}: {body}");
    Ok(Err(classify_failure(status, &body, retry_after)))
}

fn error_response(error: ApiError) -> Result<Response> {
    let mut response = Response::ok(error.body())?.with_status(error.status);
    response
        .headers_mut()
        .set("Content-Type", "application/json; charset=utf-8")?;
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
