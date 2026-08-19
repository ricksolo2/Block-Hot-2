# Testing

`npm test` covers solid, hazard, and one-way collision; malformed level
rejection; authored coin placement; camera bounds and landing response; enemy
telegraph sequencing; audio URL resolution; stable atlas ground anchors; V1
movement scaling; and block behavior. `npm run check` parses every V2
JavaScript module.

The static smoke test serves the repository over HTTP and checks all
boot-critical modules, the level, background, and sprite manifest. A visual
playthrough still needs a browser because this machine does not currently
have a headless browser runtime installed.
