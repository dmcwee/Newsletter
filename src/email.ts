import { type Newsletter, type Section, safeUrl, safeVideoUrl } from './model';
import { colors, type Role } from './themes';
import { escapeHtml as esc, formattedHtml, formattedText } from './format';
import { newsletterImages, rasterData } from './images';

const font = "'Segoe UI',Arial,Helvetica,sans-serif";
const wrap = 'overflow-wrap:anywhere;word-wrap:break-word;word-break:break-word;';
const lines = (value: string) => esc(value).replace(/\r\n?|\n/g, '<br>');
const layout = (content: string, attrs = '', height?: number) =>
  `<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" ${attrs}${height ? ` height="${height}"` : ''} style="width:100%;border-collapse:collapse;table-layout:fixed;${height ? `height:${height}px;` : ''}">${content}</table>`;

function metricCardHeights(grid: string): { desktop: number; compact: number; mobile: number } {
  const measurement = document.createElement('div');
  measurement.style.cssText = `position:absolute;left:-10000px;top:0;visibility:hidden;width:640px;font-family:${font};font-size:16px;line-height:1.55;`;
  measurement.innerHTML = layout(`<tr><td style="padding:24px 28px 8px;">${grid}</td></tr>`);
  document.body.append(measurement);
  try {
    const tallest = () => Math.max(1, ...Array.from(measurement.querySelectorAll('.metric-card'),
      card => Math.ceil(card.getBoundingClientRect().height)));
    const desktop = tallest();
    // Measure the narrowest unstacked and stacked layouts so wrapping cannot outgrow sibling cards.
    measurement.style.width = '521px';
    const compact = tallest();
    measurement.style.width = '280px';
    measurement.querySelectorAll<HTMLElement>('.stack-cell').forEach(cell => {
      cell.style.display = 'block';
      cell.style.width = 'auto';
    });
    return { desktop, compact, mobile: tallest() };
  } finally { measurement.remove(); }
}

function headerImageHeight(content: string, width = 480): number {
  // Measure the text column so inline images and Outlook's VML fill leave room for wrapped text.
  const measurement = document.createElement('div');
  measurement.style.cssText = `position:absolute;left:-10000px;top:0;visibility:hidden;width:${width}px;box-sizing:border-box;padding:36px 28px;font-family:${font};font-size:16px;${wrap}`;
  measurement.innerHTML = content;
  document.body.append(measurement);
  try { return Math.max(240, Math.ceil(measurement.getBoundingClientRect().height)); }
  finally { measurement.remove(); }
}

export function renderNewsletter(doc: Newsletter, options: { relatedImages?: boolean } = {}): { html: string; text: string } {
  const c = (role: Role) => colors[doc.theme.roles[role]].hex;
  const link = (label: string, url: string, color: string, newTab = false) => url && safeUrl(url)
    ? `<a href="${esc(url)}"${newTab ? ' target="_blank" rel="noopener noreferrer"' : ''} style="color:${color};text-decoration:underline;">${esc(label)}</a>`
    : esc(label);
  const title = (value: string) => value
    ? `<h2 style="font-family:${font};font-size:23px;line-height:1.25;font-weight:600;margin:0 0 18px;color:${c('text')};${wrap}">${esc(value)}</h2>` : '';
  const cellText = (value: string, color: string) => formattedHtml(value, color);
  const metricStyles: string[] = [];
  const imageSources = new Map(newsletterImages(doc).flatMap(({ key, image }) => rasterData(image.dataUrl)
    ? [[key, options.relatedImages ? `cid:${key}@newsletter.studio` : image.dataUrl] as const] : []));
  const imageSource = (key: string) => imageSources.get(key);
  const headerSource = imageSource('header');
  const footerSource = imageSource('footer');
  const headerContent = `${doc.header.eyebrow ? `<p style="margin:0 0 16px;font-size:12px;line-height:1.5;font-weight:600;letter-spacing:2px;">${esc(doc.header.eyebrow)}</p>` : ''}
<h1 style="margin:0 0 16px;font-size:36px;line-height:1.15;font-weight:600;${wrap}">${esc(doc.header.title)}</h1>
<p style="margin:0;font-size:16px;line-height:1.6;">${lines(doc.header.subtitle)}</p>`;
  const headerTextStyle = `padding:36px 28px;color:${c('headerText')};font-family:${font};font-size:16px;${wrap}`;
  const headerHeight = headerSource ? headerImageHeight(headerContent) : 0;
  const headerStyles = headerSource ? [
    `@media screen and (min-width:521px) and (max-width:639px){.header-image,.header-text,.header-image img{height:${headerImageHeight(headerContent, 521 * 0.75)}px!important;}}`,
    `@media screen and (max-width:520px){.header-image,.header-text,.header-image img{height:${headerImageHeight(headerContent, 280 * 0.75)}px!important;}}`,
  ].join('') : '';
  const header = headerSource && doc.header.image ? layout(`<tr>
<td class="header-image" width="160" height="${headerHeight}" background="${esc(headerSource)}" bgcolor="${c('header')}" valign="top"${doc.header.image.alt ? ` role="img" aria-label="${esc(doc.header.image.alt)}"` : ' aria-hidden="true"'} style="width:25%;padding:0;background-image:url('${esc(headerSource)}');background-position:center;background-repeat:no-repeat;background-size:cover;">
<!--[if mso]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" title="${esc(doc.header.image.alt)}" style="width:160px;height:${headerHeight}px;"><v:fill type="frame" aspect="atleast" src="${esc(headerSource)}" color="${c('header')}"/><v:textbox inset="0,0,0,0"><div style="height:${headerHeight}px;font-size:0;line-height:0;">&nbsp;</div></v:textbox></v:rect><![endif]-->
<!--[if !mso]><!--><img src="${esc(headerSource)}" alt="${esc(doc.header.image.alt)}" width="160" height="${headerHeight}" border="0" style="display:block;width:100%;height:${headerHeight}px;object-fit:cover;object-position:center;border:0;"><!--<![endif]-->
</td><td class="header-text" width="480" height="${headerHeight}" valign="middle" style="width:75%;padding:0;vertical-align:middle;">${layout(`<tr><td style="${headerTextStyle}">${headerContent}</td></tr>`)}</td></tr>`)
    : headerContent;
  const footerContent = `<p style="margin:0 0 8px;font-weight:600;">${esc(doc.footer.organization)}</p>
${cellText(doc.footer.text, c('footerText'))}
${doc.footer.url ? `<p style="margin:8px 0 0;">${link(doc.footer.linkLabel, doc.footer.url, c('footerText'))}</p>` : ''}`;
  const footerTextStyle = `padding:28px;color:${c('footerText')};font-family:${font};font-size:12px;line-height:1.6;${wrap}`;
  const footer = footerSource && doc.footer.image ? layout(`<tr>
<td class="footer-text" width="480" valign="middle" style="width:75%;padding:0;vertical-align:middle;">${layout(`<tr><td style="${footerTextStyle}">${footerContent}</td></tr>`)}</td>
<td class="footer-image" width="160" align="right" valign="middle" style="width:25%;padding:0;vertical-align:middle;text-align:right;font-size:0;line-height:0;">
<img src="${esc(footerSource)}" alt="${esc(doc.footer.image.alt)}" width="160" height="${Math.max(1, Math.round(160 * doc.footer.image.height / doc.footer.image.width))}" border="0" style="display:block;width:100%;max-width:160px;height:auto;margin:0 0 0 auto;border:0;">
</td></tr>`) : footerContent;

  function sectionHtml(section: Section): string {
    let body = '';
    if (section.type === 'paragraph') body = cellText(section.content, c('link'));
    if (section.type === 'video') {
      const source = imageSource(`video-${doc.sections.indexOf(section)}`);
      const url = safeVideoUrl(section.url) ? section.url : '';
      const label = section.linkLabel.trim();
      const width = section.position === 'above' ? 584 : 280;
      const thumbnail = source && section.thumbnail
        ? `<img src="${esc(source)}" alt="${esc(section.thumbnail.alt || label)}" width="${width}" height="${Math.max(1, Math.round(width * section.thumbnail.height / section.thumbnail.width))}" border="0" style="display:block;width:100%;height:auto;border:0;">`
        : '';
      const media = `${thumbnail && url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" style="color:${c('link')};text-decoration:underline;">${thumbnail}</a>` : thumbnail}
${label ? `<p style="margin:${thumbnail ? '12px' : '0'} 0 0;line-height:1.55;font-weight:600;${wrap}">${link(label, url, c('link'), true)}</p>` : ''}`;
      const copy = cellText(section.content, c('link'));
      if (section.position === 'above') {
        body = layout(`<tr><td class="video-media" style="padding:0;${wrap}">${media}</td></tr><tr><td class="video-copy" style="padding:16px 0 0;${wrap}">${copy}</td></tr>`,
          'class="video-layout video-above"');
      } else {
        const mediaPadding = section.position === 'left' ? '0 12px 0 0' : '0 0 0 12px';
        const copyPadding = section.position === 'left' ? '0 0 0 12px' : '0 12px 0 0';
        const mediaCell = `<td class="video-column video-media" width="292" valign="top" style="width:50%;padding:0;vertical-align:top;">${layout(`<tr><td class="video-inset" style="padding:${mediaPadding};${wrap}">${media}</td></tr>`)}</td>`;
        const copyCell = `<td class="video-column video-copy" width="292" valign="top" style="width:50%;padding:0;vertical-align:top;">${layout(`<tr><td class="video-inset" style="padding:${copyPadding};${wrap}">${copy}</td></tr>`)}</td>`;
        body = layout(`<tr>${section.position === 'left' ? mediaCell + copyCell : copyCell + mediaCell}</tr>`,
          `class="video-layout video-${section.position}"`);
      }
    }
    if (section.type === 'metrics' || section.type === 'events') {
      const cellWidth = 100 / section.columns;
      const metricClass = `metric-height-${doc.sections.indexOf(section)}`;
      const grid = (metricHeight?: number) => layout(Array.from({ length: section.rows }, (_, row) => {
        const cells = Array.from({ length: section.columns }, (_, col) => {
          const item = section.items[row * section.columns + col];
          let inner = '';
          if (section.type === 'metrics' && 'value' in item) {
            inner = `<p style="font-size:30px;font-weight:600;line-height:1.2;margin:0 0 8px;${wrap}">${esc(item.value)}</p>
<h3 style="font-size:15px;font-weight:600;line-height:1.4;margin:0 0 8px;${wrap}">${esc(item.label)}</h3>
${cellText(item.detail, c('cardText'))}`;
          } else if ('when' in item) {
            inner = `${item.when ? `<p style="font-size:12px;font-weight:600;line-height:1.5;margin:0 0 10px;${wrap}">${esc(item.when)}</p>` : ''}
<h3 style="font-size:18px;font-weight:600;line-height:1.3;margin:0 0 10px;${wrap}">${esc(item.title)}</h3>
${item.where ? `<p style="font-size:13px;line-height:1.5;margin:0 0 10px;${wrap}">${esc(item.where)}</p>` : ''}
${cellText(item.description, c('cardText'))}
${item.url ? `<p style="margin:12px 0 0;font-weight:600;line-height:1.5;">${link(item.linkLabel, item.url, c('cardText'))}</p>` : ''}`;
          }
          return `<td class="stack-cell" valign="top" width="${cellWidth}%" style="width:${cellWidth}%;padding:0 6px 12px;vertical-align:top;${wrap}">${layout(
            `<tr><td valign="top" style="padding:18px 14px;border:1px solid ${c('accent')};border-top:4px solid ${c('accent')};color:${c('cardText')};font-family:${font};font-size:14px;vertical-align:top;${wrap}" bgcolor="${c('card')}">${inner}</td></tr>`,
            section.type === 'metrics' ? `class="metric-card ${metricClass}"` : '', metricHeight,
          )}</td>`;
        }).join('');
        return `<tr>${cells}</tr>`;
      }).join(''));
      body = grid();
      if (section.type === 'metrics') {
        const heights = metricCardHeights(body);
        body = grid(heights.desktop);
        metricStyles.push(`@media screen and (min-width:521px) and (max-width:639px){.${metricClass}{height:${heights.compact}px!important;}}@media screen and (max-width:520px){.${metricClass}{height:${heights.mobile}px!important;}}`);
      }
    }
    if (section.type === 'table') {
      const header = section.showHeader ? `<thead><tr>${section.headings.map(value =>
        `<th scope="col" width="${100 / section.columns}%" bgcolor="${c('accent')}" style="padding:12px 10px;text-align:left;color:${c('accentText')};font-weight:600;border:1px solid ${c('accent')};${wrap}">${esc(value)}</th>`
      ).join('')}</tr></thead>` : '';
      body = `<table border="0" cellpadding="0" cellspacing="0" width="100%"${section.title ? ` aria-label="${esc(section.title)}"` : ''} style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:14px;line-height:1.5;color:${c('text')};">
${header}<tbody>${section.cells.map(row => `<tr>${row.map(value =>
        `<td width="${100 / section.columns}%" valign="top" bgcolor="${c('surface')}" style="padding:12px 10px;border:1px solid ${c('accent')};vertical-align:top;${wrap}">${cellText(value, c('link'))}</td>`
      ).join('')}</tr>`).join('')}</tbody></table>`;
    }
    return `<tr><td id="email-section-${esc(section.id)}" style="padding:24px 28px 8px;font-family:${font};font-size:16px;line-height:1.55;color:${c('text')};${wrap}">${title(section.title)}${body}</td></tr>`;
  }

  const sections = doc.sections.map(sectionHtml).join('\n');
  const html = `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><title>${esc(doc.subject)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>body,table,td,p,a,li{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;}body{margin:0;padding:0;}a{text-decoration:underline;}@media screen and (max-width:520px){.email-container{width:100%!important;}.stack-cell,.video-column{display:block!important;width:auto!important;}.video-inset{padding:0 0 12px!important;}}${headerStyles}${metricStyles.join('')}</style></head>
<body style="margin:0;padding:0;background-color:${c('background')};color:${c('text')};font-family:${font};">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;" aria-hidden="true">${esc(doc.preheader)}</div>
<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="${c('background')}" style="width:100%;border-collapse:collapse;">
<tr><td align="center" style="padding:24px 0;">
<!--[if mso]><table role="presentation" border="0" cellpadding="0" cellspacing="0" width="640"><tr><td><![endif]-->
<table role="presentation" class="email-container" border="0" cellpadding="0" cellspacing="0" width="640" bgcolor="${c('surface')}" style="width:100%;max-width:640px;border-collapse:collapse;table-layout:fixed;background-color:${c('surface')};">
<tr><td id="email-header" bgcolor="${c('header')}" style="${headerSource ? 'padding:0;' : headerTextStyle}">${header}</td></tr>
${sections}
<tr><td style="height:24px;line-height:24px;font-size:1px;" height="24">&nbsp;</td></tr>
<tr><td id="email-footer" bgcolor="${c('footer')}" style="${footerSource ? 'padding:0;' : footerTextStyle}">${footer}</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;

  const textSection = (section: Section): string => {
    const heading = section.title ? `${section.title}\n${'-'.repeat(Math.min(section.title.length, 60))}\n` : '';
    if (section.type === 'paragraph') return heading + formattedText(section.content);
    if (section.type === 'video') return heading + [
      section.thumbnail?.alt ? `[Image: ${section.thumbnail.alt}]` : '',
      formattedText(section.content),
      safeVideoUrl(section.url) && section.linkLabel.trim() ? `${section.linkLabel.trim()}: ${section.url}` : '',
    ].filter(Boolean).join('\n\n');
    if (section.type === 'metrics') return heading + section.items.map(item => `${item.value} - ${item.label}\n${formattedText(item.detail)}`).join('\n\n');
    if (section.type === 'events') return heading + section.items.map(item => [
      item.title, item.when, item.where, formattedText(item.description),
      item.url ? `${item.linkLabel}: ${item.url}` : '',
    ].filter(Boolean).join('\n')).join('\n\n');
    return heading + [
      ...(section.showHeader ? [section.headings.join(' | ')] : []),
      ...section.cells.map(row => row.map(formattedText).join(' | ')),
    ].join('\n');
  };
  const text = [
    headerSource && doc.header.image?.alt ? `[Image: ${doc.header.image.alt}]` : '',
    doc.header.eyebrow, doc.header.title, doc.header.subtitle,
    ...doc.sections.map(textSection), doc.footer.organization, formattedText(doc.footer.text),
    doc.footer.url ? `${doc.footer.linkLabel}: ${doc.footer.url}` : '',
    footerSource && doc.footer.image?.alt ? `[Image: ${doc.footer.image.alt}]` : '',
  ].filter(Boolean).join('\n\n');
  return { html, text };
}
