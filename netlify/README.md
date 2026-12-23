# Device requests

Each eligible product panel opens a request for its existing family. The [shared allowlist](../src/requests/requestData.ts) maps the panel to a fixed category and label. For example, the boom arm panel accepts microphone models and the ErgoArch panel accepts webcams. A maintainer still checks whether the actual product belongs in that family and can be installed on the desk.

## Production setup

1. Enable GitHub Issues in `nneeranjun/magnus-visualizer`. Verify the repository labels `device-request`, `pending-review` and the category labels listed in the shared allowlist. Create missing labels under **Issues → Labels**.
2. Create a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) limited to that repository with [Issues read and write](https://docs.github.com/en/rest/issues/issues#create-an-issue). Requests appear under the token owner's account. Prefer a dedicated account, set an expiration and rotate the token before it expires.
3. Create a [Cloudflare Turnstile widget](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/) for the production hostname. Allow any custom production domain explicitly.
4. Under Netlify **Project configuration → Environment variables**, set these values for production functions only. Keep credentials out of the repo, browser bundle and deploy previews. Never prefix them with `VITE_`.

| Variable | Value |
| --- | --- |
| `DEVICE_REQUEST_GITHUB_TOKEN` | GitHub token, secret |
| `DEVICE_REQUEST_TURNSTILE_SITE_KEY` | Public widget site key |
| `DEVICE_REQUEST_TURNSTILE_SECRET` | Widget secret key, secret |

5. Let Netlify deploy from GitHub after configuration. Open a product picker and verify the request dialog shows **Submit request**. A GET to `/.netlify/functions/device-request` returns only the public site key, or null if disabled.

The function checks the request origin, size, category, fields and [Turnstile response](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) before using GitHub. The submission endpoint never fetches the product URL. A separate rate-limited `product-lookup` function reads up to 1 MiB of HTML from a public HTTPS page. It validates each redirect (two maximum), connects only to checked public IPv4 addresses and never executes page scripts. Product JSON-LD, metadata and domain-matched titles provide editable suggestions. A missing, ambiguous or inaccessible page falls back to manual entry. Amazon product links are reduced to their marketplace and ASIN before lookup and submission. No product IDs are mapped to models. When metadata is missing, the form can suggest a name from a shared listing title or a descriptive product path with a model number. Treat these as unverified hints. Only the URL goes to the lookup function. Never infer product names from search terms. Plain Vite development uses manual entry. [Netlify rate limits](https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/) allow ten calls per IP per minute, including dialog configuration requests. Response headers are set by the function.

Both paths check normalized issue titles, including closed requests and excluding pull requests. Concurrent submissions may race. The check scans up to 1,000 issues and pull requests. If it cannot complete, automatic posting stops. The manual path warns the user to check GitHub.

Only direct submission applies the three labels. No submission triggers modeling or authorizes a merge. Treat issue content and linked pages as untrusted. Review each product before approving any follow-up work.

## Development and previews

With `npm run dev`, ordinary deploy previews, missing settings or a blocked widget, the dialog prepares a GitHub draft. The visitor reviews and submits it on GitHub with their own account. The draft is editable, so enforce the same scope during review.

Run `npm test -- tests/deviceRequests.test.ts` to exercise the endpoint with simulated services and no live credentials. Test the UI under **Peripherals → Thunderbolt hub or dock → Request a hub or dock**. Opening the draft alone does not post it.

### Testing direct submission on a trusted preview

For a temporary live test, use a separate widget restricted to the exact preview hostname and a short-lived issues-only token. Set the three keys above with the prefix `DEVICE_REQUEST_PREVIEW_` in place of `DEVICE_REQUEST_` as overrides for the trusted source branch only. Leave all shared contexts empty. Never give untrusted PRs these credentials. Rebuild after changing settings.

The preview creates real public issues with a `[Preview test]` prefix to keep duplicate checks separate from production. Close the test issue, revoke the test token and clear the overrides after testing.
