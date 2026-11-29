# API boundary

Place typed HTTP functions here. Server Components call server-safe functions directly;
interactive feature components call the same typed API layer through TanStack Query hooks.

Never put tenant IDs, roles, or permission decisions in browser-controlled request data.
