# Preview of host discovery

This offline exercise starts E1-04, E3-02 and E5-01. It gives desktop, browser and phone implementers common test inputs for the first step before sign-in. The two services can run independently. The [two example documents](examples.json) intentionally repeat an installation ID across products. Identity requires the complete product, HTTPS origin and installation ID.

The [typed proposal](discovery.ts) and [tests](discovery.test.mjs) use an injected fake reader. They make no network requests. The response format and operation names are proposals. No server, login method, native storage or access grant is implemented here.

Run the examples with Node 22.12+ or 24 from the repository root.

```sh
node --experimental-strip-types --test storybook/contracts/discovery.test.mjs
```

## Initial behavior

- Pass a normalized origin without a trailing slash. Resolve user input to the canonical HTTPS origin only after showing it for confirmation. Reject credentials, query strings and paths. A future network adapter must verify TLS, refuse redirects before following them, send no credentials, bound response size and stop on timeout.
- Read only the selected products. Each call returns independently. Cancel the previous selection when a user changes hosts and discard previous results. Leave unrelated results available if one service fails.
- For version 1, require the selected client's own supported read at version 1. Do not infer a phone feature from a desktop capability. Drop unknown actions, including writes. Show only the product, canonical origin, installation ID and known read from the validated result.
- A first visit requires identity review. Persist a binding only after explicit confirmation and a separate, authenticated enrollment. Authorization and membership checks remain with the service for every read.

| Result           | Surface behavior                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `review`         | Show the claimed identity and a review action. Keep data and privileged actions unavailable until authenticated. |
| `invalid-origin` | Return to the server field. Offer an HTTPS example.                                                              |
| `wrong-host`     | Stop. Recheck the original invitation or contact the administrator. Keep the saved binding unchanged.            |
| `incompatible`   | Explain that this client or protocol lacks support. Keep other products usable.                                  |
| `offline`        | Offer a retry without resetting the other service.                                                               |
| `malformed`      | Explain that the response could not be verified. Omit any raw response text.                                     |
| `cancelled`      | Ignore the late result. Preserve the new selection.                                                              |

Before adopting a wire format, agree on protocol ranges, expiry, login methods and verified identity with both host maintainers. Port the fixtures to the real decoders. Test certificate renewal, revocation, same-origin replacement and stale responses through the real transports. Device grants and mutation receipts require their own review.
