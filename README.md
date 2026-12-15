# Newsletter Studio

A browser-only newsletter builder with Microsoft Human, Vibrant, and Dimensional palette presets, structured editing, and an email preview. No backend, account, CDN, or sending service is used.

## Run

Use Node.js 22.12+ and npm:

```powershell
npm.cmd install
npm.cmd run dev
```

Open the local address printed by Vite. On platforms without PowerShell execution-policy restrictions, `npm` works in place of `npm.cmd`.

To make a portable app:

```powershell
npm.cmd run build
```

Open `dist\index.html` directly in a modern browser, or put it on a static HTTPS host. This **one file includes the entire application** and works offline. Distribute that file, not the source `index.html`. Browser policy can restrict saving/downloads on local-file pages; a local development server or static HTTPS host is an alternative. No runtime server APIs are needed.

If a corporate npm proxy returns `EALLOWREMOTE` for a mirrored tarball, use your organization's approved upstream registry with `npm.cmd install --registry=<approved-registry-url>`; do not disable package or script policies. The checked-in lockfile records the registry that supplied the dependencies.

## GitHub Pages hosting

`.github/workflows/deploy-pages.yml` publishes the app from **newsletter-studio-app**. Every push to that branch installs the locked dependencies with Node.js 22, runs unit/editor tests, type-checks, and builds the single-file app. Deployment runs only after a successful build.

In the repository's **Settings > Pages**, set **Build and deployment > Source** to **GitHub Actions**. The workflow uploads only `dist` and deploys it to the `github-pages` environment using GitHub's built-in token. No personal access token, backend, `gh-pages` branch, or committed build output is needed. If that environment has branch restrictions, allow `newsletter-studio-app`.

The published site for this repository is **https://davidmcwee.com/Newsletter/**, using the account's existing GitHub Pages custom domain with HTTPS enforced. The existing relative Vite base and hash routes work under the repository path. For another account or domain, use the URL shown in **Settings > Pages** or the deployment environment. Newsletter drafts remain in the visitor's browser, not GitHub; local-file drafts are not automatically copied to the hosted site's separate browser storage.

Open **Actions > Publish Newsletter Studio** to follow a deployment or rerun a previous run. A manual `workflow_dispatch` trigger is also defined, but GitHub exposes it only once the workflow exists on the default branch; until then, push to `newsletter-studio-app` or rerun a previous run. Each successful build also saves a **newsletter-studio-portable** artifact for 14 days: download and unzip it to obtain the offline `index.html`. The Pages artifact has its own short retention; expiration of either artifact does not take down the already-deployed site.

## Compose

- **Theme & settings:** choose a newsletter preset, optionally adjust palette-constrained color roles, and set the subject and inbox preview text. Applying a preset resets colors but keeps content.
- **Header:** edit the edition/eyebrow, title, and plain-text subtitle; optionally choose a local image for the full-height left panel.
- **Body:** add stories, metric ribbons, event cards, data tables, and videos. Select a section in the outline to edit, move, duplicate, or delete it.
- **Footer:** edit the organization, supporting text, and optional labeled link; optionally choose a local image to the right of the text, flush with the newsletter's right edge.

Metric/event grids support **1-4 columns and 1-8 rows**. Data tables support **1-4 columns and 1-8 body rows**, plus an optional heading row. Card layouts reflow in reading order. Table cells keep their coordinates. Reducing a layout asks for confirmation if any populated cards, cells, or headings would be deleted. Cancel preserves everything. There are at most 40 body sections.

All metric boxes within a section share the height of its tallest metric, including across rows. Heights recalculate when content or layout changes and are included in preview, HTML, and EML output. Narrow-screen rules reserve enough shared height for wrapped text, so compact/mobile previews can have extra space. Separate metrics sections size independently; event cards keep their content-driven heights.

The preview uses the same HTML generator as exports. It follows the selected section and supports desktop/mobile widths. Side-by-side Compose, editing, and preview panels scroll independently without stretching the page. The preview keeps its selected width and scrolls horizontally when space is limited. On smaller screens, use **Edit newsletter / Preview email** to switch views. Newsletter links cannot navigate the editor from the sandboxed preview.

### Color guide

Open **Color guide** in the top navigation for a second, offline page inside the same portable app. It shows a labeled newsletter example and explains all 12 color settings using your current theme, color names, and hex values. In particular, **Accent text** controls data table heading text, not every title or bold word.

Use **Change [setting]** to return to the editor with that exact color control expanded and focused. Your draft is preserved when switching pages; guide labels and examples are never included in exports. `#color-guide` supports direct opening, reload, and browser Back/Forward navigation.

### Text formatting

Use the toolbar or type this limited syntax in story text, metric supporting text, event descriptions, video paragraphs, table cells, and footer text:

```text
**Bold text** and *italic text*
[Descriptive link](https://example.com)
A new line is a line break.

A blank line starts another paragraph.

- First bullet
- Second bullet
```

Formatting is intentionally limited, not full Markdown. Nested emphasis, inline images in text, arbitrary HTML, and nested lists are not supported. HTML is shown literally, never executed. Header/title/label fields are plain text. Links must use `https://`, `http://`, or `mailto:` with no credentials, spaces, or control characters.

### Header and footer images

Use **Choose header image** or **Choose footer image** to select a file from your desktop or any local folder. Each area supports one image, with replace/remove controls and editable alt text. Leave alt text blank for purely decorative images.

The header reserves the left quarter of the newsletter for a centered, cover-cropped image that fills the entire header height while keeping editable text to its right. Portrait images work best; keep important details near the center. The image panel stays beside the text at narrow widths. The footer shows the whole image without cropping in the right quarter, vertically centered beside the footer text and touching the newsletter's right edge (no right padding).

Compact/mobile header heights reserve room for wrapped text so the inline image fills the header; this can leave extra space around shorter text at some widths.

PNG, JPEG, and WebP files up to **10 MB / 40 million pixels** are accepted. Images are decoded and re-encoded locally, resized to at most 1600px on the longest side and reduced as needed to **512 KB per image**. WebP is converted to PNG for email compatibility; JPEG remains JPEG. SVG, animated formats, image hosting, and remote image URLs are not supported.

Both images are included in browser autosave and JSON backups; the original desktop files are not referenced or uploaded. The total JSON limit remains 2 MB. HTML downloads embed data URLs for standalone viewing, but some email clients strip them: use **EML export for Outlook**, which packages images as inline MIME attachments referenced by Content-ID (`cid:`). The header includes a standard image element so clients that remove background images or VML can still display its attachment, with cover cropping where supported and a VML fill for classic Outlook. Its desktop height is measured from the actual header text during rendering. Font substitution or client-side transformations may change the result, so check an Outlook test message with your chosen images. If images are blocked, header/footer text remains real, readable text.

### Video/Image sections

Choose **+ Video/Image** and use **Choose video thumbnail/Image** to select a local image. Set **Redirection URL** to an `http://` or `https://` destination such as a website, video, or other content; leave it blank for an image without a link. Add a title and formatted **Description**; use **Video/Image position** to place the image **left of**, **right of**, or **above** the description. The whole image is displayed without cropping; a wide, 16:9 image works well.

For Outlook compatibility, this is a **linked image**, not an embedded video player. Clicking the image or visible text link opens the redirection URL; recipients must have access to that destination. Clear **Link text** to omit the text link from previews, copied messages, and exports (whitespace-only labels are also omitted). An image with a URL remains clickable without link text; without a URL, it is a standalone image. A supplied text link remains available when images are blocked or no image has been chosen. URL and image can be left empty while drafting. Images and their text links open in a separate tab from the editor preview, leaving your draft in place. The preview still blocks scripts and navigation of the editor itself.

Video thumbnails use the same local image formats, limits, and replace/remove/alt-text controls as header/footer images. They are preserved in autosave and JSON and packaged as separate CID attachments in EML, without uploading or referencing the original image files. No video files, remote thumbnail fetching, autoplay, or inline playback are supported. At narrow widths in modern email clients, side-by-side video layouts stack in reading order (left: thumbnail then paragraph; right: paragraph then thumbnail). Classic Outlook retains the selected table layout.

## Save, recover, and share

The app autosaves a valid draft after a short pause and shows whether it succeeded. Storage is **local to the browser/profile and origin**; local-file storage can vary between browsers. Clearing browser data, moving the app, private browsing, storage quotas, or organization policies may affect it. No content is sent to a service.

**Save JSON** is the portable backup. Use it regularly; autosave is not a backup service. Invalid editor fields pause autosave and disable exports until corrected.

**Import JSON** validates the whole document before asking to replace the current draft. Canceling or importing an invalid file leaves the current draft unchanged. Files must be 2 MB or smaller. A damaged or unsupported stored draft pauses autosave without overwriting it: download the stored JSON for recovery, then explicitly choose whether to replace it. Storage errors leave the in-memory draft available for JSON export.

The JSON contract is defined by `newsletterSchema` in `src\model.ts`. Version 1 contains:

| Property | Contents |
|---|---|
| `version` | `1`; unknown versions are rejected |
| `subject`, `preheader` | Email subject and inbox preview text |
| `theme` | `family` and named `roles` referencing the typed color catalog |
| `header` | `eyebrow`, `title`, `subtitle`, optional `image` |
| `sections` | Ordered `paragraph`, `metrics`, `events`, `table`, or `video` objects |
| `footer` | `organization`, `text`, `linkLabel`, `url`, optional `image` |

Sections and cards have stable IDs. Grids store `rows`, `columns`, and exactly that many `items`. Tables store `headings` and rectangular `cells`. Export a sample to obtain a complete valid document. Unknown properties, mismatched dimensions, unsafe links, duplicate IDs, out-of-palette colors, and low-contrast role combinations are rejected. Text fields are capped at 500 characters for titles/labels or 20,000 for body fields, within the overall JSON size limit. Browser storage uses `newsletter-studio.draft.v1`.

Optional image objects contain `dataUrl` (embedded PNG/JPEG), `alt`, `width`, and `height`. Existing version-1 JSON files without images still import unchanged. Older app builds may reject image-bearing files, so use the updated build when sharing them.

Video sections store `id`, `title`, `type: "video"`, `content`, `url`, `linkLabel`, `position` (`left`, `right`, or `above`), and an optional `thumbnail` image object. Existing version-1 drafts without videos remain compatible; use this updated app to import video-bearing files.

### Generate JSON with Copilot, Cowork, or another tool

Attach or provide these files to the generation tool:

- [`newsletter.schema.json`](newsletter.schema.json): self-contained **JSON Schema Draft 2020-12**, with field descriptions, all five section types, supported palette tokens, three complete accessible theme presets, grid/table count validation, link rules, and optional-image requirements.
- [`examples\newsletter.example.json`](examples/newsletter.example.json): an importable example containing every section type. Its metrics and content are explicitly fictional; replace them with verified source material.

Use the **JSON Schema** and **Example JSON** download buttons beside **Color guide** to get both files from the app. They are bundled into the portable HTML and work offline, on either page, without exporting or replacing your current draft.

Example prompt:

```text
Read the attached newsletter.schema.json and newsletter.example.json.
Generate one Newsletter Studio version-1 JSON document from the notes below.
Use the complete Human theme example from the schema without changing its roles.
Output only the JSON object: no Markdown fences, commentary, or $schema property.
Give every section a unique ID and every card a unique ID within its section.
Include all required fields. Use empty strings for unknown text or URLs.
Do not invent metrics, dates, links, or facts. Omit optional images and thumbnails
unless I supply genuine PNG/JPEG data; never fabricate base64 or use file paths.
Ensure card counts equal rows * columns and tables match their stated dimensions.
Keep the two-space-indented UTF-8 document under 2 MiB.

Newsletter notes:
[Paste verified content and the desired section order here.]
```

Save the generated document as `.json` and use **Import JSON**. Import the generated newsletter, **not the schema file**. The schema is a generation reference, not a change to the app's document format.

The app remains the final validator. Standard schema validation cannot check uniqueness by ID alone, embedded image signatures/decoded size, safe links inside formatted text, the app's exact URL parsing and UTF-16 length rules, total serialized byte size, or color contrast. The schema describes these additional rules; copying an unchanged theme preset avoids contrast mistakes. A schema-valid document can still fail import if it breaks an app-only rule. Tools with restricted structured-output schema dialects may need adaptation; supplying these files as prompt references does not require that API feature.

The development-only Ajv tests validate the published schema, examples, palettes, and every supported grid size against the current app model. Ajv is not bundled into the offline editor.

## Copy to Gmail

Choose **Copy message** to place the rendered newsletter body on your clipboard as **HTML and plain text**. Only the email content is copied, not editor controls. In a Gmail compose window, turn off **More options > Plain text mode** and paste normally with **Ctrl+V / Command+V**. Enter the subject and recipients separately; copying does not populate them or send anything.

Automatic copying requires a browser with rich clipboard support, a secure context (usually HTTPS or localhost), and clipboard permission. Success is reported only after the browser confirms the write. If support is missing or permission is denied, the app reports the failure and opens **Copy message manually**. Choose **Select message**, press **Ctrl+C / Command+C**, then paste in Gmail. A selectable **Plain-text alternative** is available if formatted selection is unsupported. You can also open this dialog from **Theme & settings > Copy to Gmail > Copy manually**. The manual path does not require programmatic clipboard access and is available in the portable app.

Gmail can change styles, table layouts, spacing, and responsive behavior when pasting or sending. Header/footer images and video thumbnails are embedded data URLs; Gmail may strip them. Clipboard copying does **not** upload images or package MIME/CID attachments. Insert missing images using Gmail's own image controls. Video sections remain linked thumbnails/text, not embedded players. Always inspect the compose result and send yourself a test message before distribution; browser tests do not establish Gmail fidelity.

No Gmail account, OAuth, or direct sending is implemented. A future direct-send integration would require separately authorized Gmail access and a reviewed authentication/token-storage design.

Creating a feature-branch PR does not deploy this change. Merging it into **newsletter-studio-app** triggers the existing build/test/Pages publish workflow; pushing or merging template-only **master** does not.

## Export to Outlook

**Export to Outlook** downloads an **EML** file with a UTF-8 encoded subject, HTML body, and plain-text alternative. It does **not** send email, select a sender/recipients, or insert anything into an Outlook Drafts folder. MSG is not generated.

Open the downloaded file with Outlook. A conventional `X-Unsent: 1` header requests draft-like behavior, but this is **best effort**, not consistent across clients. Some versions open a received message instead of a compose window. Where available, use **Actions > Edit Message** or forward it, remove forwarding decorations if appropriate, and review the result. Add the intended sender, recipients, and subject before sending.

New Outlook / Outlook on the web may not support turning a local EML into an editable draft. **Download email HTML** under **Theme & settings > About Outlook export** downloads the standalone email document as a fallback for an organization-supported HTML email workflow. Opening an HTML file, copying rendered content, or forwarding an EML is not guaranteed to preserve every detail in every Outlook composer.

### Rendering approach and limits

The email uses a centered 640px layout, nested presentation tables, explicit cell widths, inline colors/styles, solid backgrounds, safe fonts, and classic-Outlook/MSO resets. Data tables retain semantic column headings. Modern clients can stack metric/event cards on narrow screens; classic Outlook retains the selected table columns.

The **browser preview is not Outlook's rendering engine**. Classic Windows Outlook, new Outlook, web, mobile, display scaling, dark mode, and organization policies can change rendering. Text colors are paired at 4.5:1 or better before client transformations, but client-enforced dark mode may alter them. Four-column layouts work best with brief content. Long unbroken strings and very large newsletters may wrap differently or be clipped/paginated by clients.

No native Outlook rendering or editable-draft compatibility is claimed solely from browser tests.

### Outlook acceptance checklist

Use a representative newsletter with all section types, long/short text, Unicode, links, four-column grids, local header/footer images, and video thumbnails in each position:

1. Open the EML in **classic Outlook for Windows** and record whether it opens as an editable draft or a received message.
2. Check header/footer fills, the full-height cropped header image, the flush-right uncropped footer image, video thumbnail placement, spacing, fonts, all table columns/rows, long-word wrapping, and links. Verify images still display without access to the original files, and check readable text and video text links with image loading disabled. Review at normal and increased display scaling.
3. Compose or forward using the supported path, send to yourself, and compare the received message with the preview. Check plain-text fallback if your client permits it.
4. Repeat in **new Outlook and Outlook on the web**, documenting any EML import/editing limitation rather than assuming it supports classic Outlook's workflow.
5. Review the received message at narrow widths and in light/dark mode. Check link destinations and recipient/sender fields before a real send.

## Brand reference

Newsletter colors are drawn from the supplied `Microsoft-Color-Guidelines-April_2026.pptx`. The deck's title slide says **May 2026** despite its filename. Core hex values come from slides 6/11, palette membership from 8-10, and contrast guidance from 27-30. Presets are accessible **palette-based interpretations**, not a claim that Microsoft approved these newsletter templates. Undefined/ambiguous shades were not invented. The original deck is not redistributed.

The editor chrome uses a separate Clawpilot UI theme; it is never included in exported emails. UI light/dark mode follows the system, with optional `?scoutTheme=light` or `?scoutTheme=dark` overrides.

## Verification

```powershell
npm.cmd test
npm.cmd run build
npm.cmd exec playwright -- install chromium
npm.cmd run test:browser
```

If you prefer an installed Microsoft Edge rather than downloading Chromium:

```powershell
$env:PLAYWRIGHT_CHANNEL = 'msedge'
npm.cmd run test:browser
```

Unit/editor tests cover validation, palette contrast, resizing/cancellation, recovery, JSON round trips, safe HTML formatting, and MIME encoding. Browser tests open the **built file directly**, exercise offline editing/persistence/import/downloads, and check responsive preview behavior. Tests do not send mail or require Outlook.

`npm.cmd run build` includes TypeScript checks. The Node-specific Web Storage global is disabled for Vitest workers when supported so tests use jsdom's browser storage instead.
