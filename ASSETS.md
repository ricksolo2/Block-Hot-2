# Assets

Character art is processed offline by `tools/bake_sprites.py`. The baker
removes border-connected backgrounds, decontaminates antialiased edges, trims
transparent space, and writes an art-derived foot anchor into
`assets_baked/manifest.json`. The browser only loads baked PNGs and metadata;
it performs no pixel processing at startup.

Install pipeline dependencies and bake the current Level 1 set with Python 3:

```bash
python3 -m pip install -r requirements-pipeline.txt
python3 tools/bake_sprites.py --src assets --out assets_baked --max-height 640 \
  --list assets_sprite_sources.txt
```

The checked-in Level 1 manifest contains 15 baked assets. Background and
cutscene images remain normal opaque images and must not be passed through the
sprite baker. Runtime placement uses one player scale derived from
`mc_idle_standing_right`; it never rescales each animation pose independently.
