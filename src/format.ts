import { safeUrl } from './model';

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]!);
}

function inline(value: string, linkColor: string): string {
  const token = /\[([^\]\n]+)\]\(([^)\n]*)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;
  let html = '', start = 0;
  for (const match of value.matchAll(token)) {
    html += escapeHtml(value.slice(start, match.index));
    if (match[1] !== undefined) {
      html += match[2] && safeUrl(match[2])
        ? `<a href="${escapeHtml(match[2])}" style="color:${linkColor};text-decoration:underline;">${escapeHtml(match[1])}</a>`
        : escapeHtml(match[0]);
    } else if (match[3] !== undefined) html += `<strong>${escapeHtml(match[3])}</strong>`;
    else html += `<em>${escapeHtml(match[4])}</em>`;
    start = match.index + match[0].length;
  }
  return html + escapeHtml(value.slice(start));
}

export function formattedHtml(value: string, linkColor: string): string {
  return value.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/).map(block => {
    const lines = block.split('\n');
    let html = '', paragraph: string[] = [], bullets: string[] = [];
    const flushParagraph = () => {
      if (paragraph.length) html += `<p style="margin:0 0 12px;line-height:1.55;">${paragraph.map(line => inline(line, linkColor)).join('<br>')}</p>`;
      paragraph = [];
    };
    const flushBullets = () => {
      if (bullets.length) html += `<ul style="margin:0 0 12px;padding-left:22px;">${bullets.map(line => `<li style="margin:0 0 4px;line-height:1.55;">${inline(line, linkColor)}</li>`).join('')}</ul>`;
      bullets = [];
    };
    for (const line of lines) {
      if (/^- /.test(line)) { flushParagraph(); bullets.push(line.slice(2)); }
      else { flushBullets(); paragraph.push(line); }
    }
    flushParagraph();
    flushBullets();
    return html;
  }).join('');
}

export function formattedText(value: string): string {
  return value
    .replace(/\[([^\]\n]+)\]\(([^)\n]*)\)/g, '$1 ($2)')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1');
}
