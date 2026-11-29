# Yassine Inox

Yassine Inox is a bilingual configurator, quotation inbox, and trade workspace for made-to-measure stainless-steel work. The customer can configure several rooms, compare designs, estimate a project in MAD, and send it to the workshop without an account. Every submitted project gets a durable reference and an immutable original estimate.

## Run locally

Requires Node.js 24. There are no npm dependencies.

```powershell
npm.cmd run dev
```

Open [the configurator](http://127.0.0.1:3210/), [the Horizon sample link](http://127.0.0.1:3210/i/horizon), [the workshop](http://127.0.0.1:3210/atelier), or [the trade workspace](http://127.0.0.1:3210/pro). Set `$env:PORT='3292'` before starting if the default port is busy. You can copy `.env.example` to `.env` to configure local settings. Demo data is seeded in `data/demo.sqlite` on first run.

| Demo workspace | Username | Password |
| --- | --- | --- |
| Workshop | `atelier` | `atelier-demo` |
| Studio Atlas | `studio` | `studio-demo` |
| Chantier Rif | `chantier` | `chantier-demo` |

## Customer, workshop, and trade

- Start on a model link or use the configurator. Switch between French and Moroccan Darija using the header. Enter dimensions in centimetres using Arabic or Latin digits, duplicate the room, and compare the same opening in two variants.
- Use **Voir chez moi** to open photo placement. Select the four corners clockwise from the upper left. Drag a marked corner or edit its coordinates. Save or download the composite. An attachment reaches the workshop only when selected and consented to in the request form. The customer receipt can revoke that attachment.
- Submit the project and keep the quote link. If a workshop WhatsApp number is configured, a separate user action opens a prefilled draft. **Copier le résumé** can be used with any messaging service.
- In **Atelier**, review the original estimate and its installation source. Confirm and complete a visit, record any fee collected, verify measurements, issue a firm quote, capture acceptance of that revision, and enter actual cost. **Barème** lets staff preview and publish dated price revisions and approve product options. **Rentabilité** reports completed jobs and flags missing costs.
- In **Espace pro**, create a named property, save specs, revise measurements, and duplicate a property against the active rate book. Quote links open a branded, print-ready statement. Switch to French or Darija and choose **Imprimer / PDF**, then the browser’s **Save as PDF** destination.

## Reference mapping

The supplied photos informed silhouettes only and are not included in the public repository or gallery. Demo gallery links show generated models. Publish workshop photography through **Atelier → Réalisations** after recording consent.

| Model | Workspace reference | Geometry carried into the model |
| --- | --- | --- |
| Horizon | `00e2d19f-7bcc-4222-9d40-33abe29f9f36.png` | Rectangular frame, vertical infill, two horizontal ties and a centered removable ornament |
| Courbe | `e7c7b580-22fc-4d24-9c82-6bbaf8c1d66b.png` | Lower outward sweep in a rectangular reveal and repeated horizontal ties |
| Saillie | `9e82d582-5759-430b-bb94-bb3b439b1552.png` | Projecting round rails, round mount plates, curved uprights and collars |

The external catalogue was used for Moroccan workshop terminology and product categories. [MAF METAL inox catalogue](https://mafmetal.com/inox)

Four further window designs come from `WINDOWS/` and eleven door designs come from `DOORS/`. The `reference` field in `public/openings.mjs` maps each parametric design to its supplied file. The new catalogue entries include corner returns, collars, square steel frames, double leaves, handles, arches, rays, and rosettes. Their default dimensions are illustrative. Enable the individual product and confirm rates in **Barème** when pricing is approved.

## Blender model catalogue

Open `output/models/Yassine-Inox-Catalogue.blend` in Blender. The **Yassine Inox | Catalogue** scene contains 24 editable collections for the supplied windows and doors, three original guard designs, laser panel, and steel-only, clear-glass and frosted-glass stair guard options. Hide other collections in the Outliner to work on one model. The brushed-steel shader is assigned by default; polished and graphite steel materials and clear/frosted transmission-glass materials are also available in Material Properties. Glass panels have eased edges and individual clamps; steel profiles use rounded cross-sections or swept tubes. The accompanying `output/models/<design>-<glass>.glb` files provide separate 3D previews for each option. In the customer configurator, the stair guard glass selector changes the preview, AR mesh and bill together; glass choices remain subject to workshop approval.

To regenerate from the configurator's geometry (example commands in PowerShell):

```powershell
node scripts/export-blender-data.mjs "$env:TEMP\yassine-catalogue.json" brushed
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --python scripts/blender_catalog.py -- "$env:TEMP\yassine-catalogue.json" "$PWD\output\models\Yassine-Inox-Catalogue.blend"
```

Replace `brushed` with `polished` or `graphite` to regenerate the assigned steel finish. Glass variants remain separate collections; only the `glass` design and stair guard have glass options. This catalogue is a visual interpretation of the photos, not an exact fabrication drawing. Dimensions, glass specification, anchorage and safety compliance require workshop engineering and site measurement.

## Nuances, finitions et panneaux

Le configurateur propose les nuances 304, 304L, 316 et 316L. Ces choix sont conservés dans les liens de configuration, les demandes et les devis. L’estimation automatique existante s’applique au 304. Les autres nuances et les panneaux laser passent par le chiffrage atelier. Le molybdène du 316 et du 316L améliore la résistance à la corrosion dans les environnements chlorurés. Le choix final dépend de l’exposition et du projet. [Outokumpu, fiches des nuances inox Supra](https://www.outokumpu.com/en/products/product-ranges/-/media/files/products/supra/outokumpu-supra-range-datasheet.pdf)

Les finitions satinée et miroir s’appliquent aussi au [modèle de panneau laser](http://127.0.0.1:3210/i/laser). Les trois échantillons WebP (mat brossé, miroir et découpe laser) sont des illustrations générées pour la démo, pas des photographies de produits.

## Share the client AR preview

Run the isolated preview and then start the Cloudflare Quick Tunnel from another terminal.

```powershell
$env:DEMO_MODE='1'
$env:PREVIEW_ONLY='1'
$env:PORT='3294'
node server.mjs
```

```powershell
cloudflared tunnel --url http://127.0.0.1:3294 --protocol http2 --no-autoupdate
```

This preview uses a dedicated `demo-preview.sqlite` file and makes the catalogue, configurator, local photo overlay, and AR routes available. Quote submissions and workshop and trade access are disabled in preview mode. Share the HTTPS address printed by Cloudflare, or add a route such as `/i/ondine` for a double door or `/i/angle` for a window grille. The Quick Tunnel address is temporary. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

On iPhone, open the HTTPS page in Safari. On Android, use Chrome with a supported AR device and Google Play Services for AR. Set the opening dimensions, choose **Voir chez moi en AR**, and open **Ouvrir la caméra AR**. Safari uses the vertical-plane USDZ through Quick Look. Android tries WebXR when available and otherwise offers Scene Viewer with vertical placement and resizing disabled. **Mode photo** is available from the placement dialog. [Apple Quick Look](https://developer.apple.com/quick-look-gallery/) · [Google Scene Viewer](https://developers.google.com/ar/develop/scene-viewer)

## Architecture and pricing

- A Node HTTP server uses SQLite in WAL mode. `migrations/001.sql` is applied at startup. Private consented images are in the database and follow the associated project’s access controls. SQLite and the browser's Canvas API allow the local app to run without downloads or external services.
- `public/model.mjs` defines parameter paths and derives the bill of materials. Canvas renders interactive perspective views, the photo tools use a four-point projective transform, and the export routes sweep the same paths into metre-scale meshes. Camera images provide display alignment only. A measured and approved workshop revision is required for a firm quote.
- All monetary amounts are in integer centimes. Material and tax are rounded to the nearest centime and unit selling charges are rounded up. Target pricing divides cost by one minus the gross margin. Shared setup and travel are charged once per visit group with priced work. Paid visit credits are recorded independently of discounts and cost.
- Read and edit capabilities are separate. The read URL omits personal contact details, internal costing and private photos. Workshop and trade use server-side sessions. Trade work is scoped by organization. Pricing approval, visit conflicts, submission idempotency, and revision issuance are enforced on the server.
- Android browsers with immersive WebXR and hit testing can try vertical placement. The iOS route supplies a vertical-plane USDZ with scaling disabled in Quick Look. A desktop QR link restores the model configuration on an accessible host. A localhost-only address is only available on the device running the server. Photo placement is available independently of native AR. [Apple anchoring documentation](https://developer.apple.com/documentation/usd/placing-a-prim-in-the-real-world) · [Apple Quick Look integration](https://developer.apple.com/videos/play/wwdc2020/10604/?time=419)

## Production setup

1. Use a current Node 24 runtime. Run `npm.cmd run build` and `npm.cmd test`.
2. Set `DEMO_MODE=0`, the HTTPS external URL in `PUBLIC_ORIGIN`, and a dedicated `ADMIN_PASSWORD` of at least 16 characters. Set `PORT`, `BIND_HOST` and `DATA_DIR` for the service. Set `WHATSAPP_NUMBER` from the approved workshop contact and provision organization accounts with `TRADE_ACCOUNTS_JSON` from your secrets manager.
3. Run `npm start` behind an HTTPS reverse proxy with a persistent, private data volume. Keep the data directory outside the published web root. Production starts with a separate empty `workshop.sqlite`. Publish only approved options, rates, photos, zones and visit terms.
4. Back up SQLite with its online backup API. Restore to a fresh staging directory first, then start the app pointed at that directory and verify quotes and the active price book.

```powershell
node scripts/database.mjs C:/private/inox/workshop.sqlite C:/backups/inox/workshop-2026-11.sqlite
node scripts/database.mjs C:/backups/inox/workshop-2026-11.sqlite C:/staging/inox/workshop.sqlite
```

The destination directory must exist and the destination file must be new. Each copy verifies SQLite integrity. Use the same process for `demo.sqlite` when exercising a demo restore.

## Verification and launch inputs

`npm test` exercises profile thresholds, geometry and material consistency, localized measurements, mixed quotes, fee arithmetic, immutable estimates, duplicate submissions, slot contention, stale edits, trade isolation, consent, credit idempotency, and backup/restore. `npm run test:browser` uses an isolated Chromium DevTools endpoint on port 9331 and its own temporary demo database. It opens the direct link, tests the 390 px French and Darija workflow, submits a photo-consented quote, produces both PDF versions, and opens the workshop inbox. To retain screenshots and PDFs during this test, set `INOX_BROWSER_OUTPUT` to an existing directory outside the repository.

Before public launch, Yassine needs to supply the approved catalogue and material specifications, dimensions and mounting rules, consent-cleared gallery photos, business contact, service zones, schedule, rate card, visit credit and tax settings. Compare published rates with completed-job records. Have a Moroccan speaker review the Darija wording. Record wall placement, scale, glass appearance, and failure recovery on actual iPhone and Android devices. Production HTTPS deployment, real-device AR, and workshop sign-off are pending.
