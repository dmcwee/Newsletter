import { colors, roleLabels, roleNames, type Role, type Theme } from './themes';

const descriptions: Record<Role, string> = {
  background: 'The area outside the newsletter, surrounding its header, body, and footer.',
  surface: 'The main canvas behind body sections and data table cells. Cards have their own background.',
  text: 'Section titles, story paragraphs, video paragraphs, and data table cells. Header, card, and footer text have separate settings.',
  header: 'The solid fill behind your newsletter title and subtitle. This does not recolor the header image.',
  headerText: 'Your edition line, newsletter title, and subtitle, on the header background.',
  accent: 'Data table heading backgrounds and borders, plus metric and event card outlines and top borders.',
  accentText: 'Text in a data table heading row. This does not change story titles or all bold text.',
  card: 'The fill inside metric boxes and event cards, separate from the body background.',
  cardText: 'Metric values, labels, supporting text, event details, and links inside cards.',
  link: 'Links in stories, video sections, and data table cells. Card links use Card text; footer links use Footer text.',
  footer: 'The closing block behind your organization name, footer text, and footer link.',
  footerText: 'Your organization name, closing text, and footer link, on the footer background.',
};

export function ColorGuide({ theme, onEdit }: { theme: Theme; onEdit: (role: Role) => void }) {
  const c = (role: Role) => colors[theme.roles[role]].hex;
  return <main className="color-guide" id="color-guide" aria-labelledby="color-guide-title">
    <div className="guide-heading">
      <div>
        <span className="eyebrow">KNOW WHAT YOU ARE CHANGING</span>
        <h2 id="color-guide-title">Your newsletter, color by color.</h2>
        <p>These examples use your current newsletter colors, not the editor&apos;s light or dark theme.</p>
      </div>
      <span className="guide-palette">{theme.family} palette</span>
    </div>
    <div className="guide-layout">
      <figure className="guide-specimen">
        <figcaption>A labeled example</figcaption>
        <p className="help-note">Illustration only: labels and sample content are not added to your newsletter.</p>
        <div className="guide-outer" style={{ backgroundColor: c('background') }}>
          <span className="guide-annotation">Outer background</span>
          <div className="guide-email" style={{ backgroundColor: c('surface'), color: c('text') }}>
            <div className="guide-sample-header" style={{ backgroundColor: c('header'), color: c('headerText') }}>
              <span className="guide-annotation">Header background</span>
              <h3>Header text</h3>
              <p>Your title, edition, and subtitle.</p>
            </div>
            <div className="guide-sample-body">
              <span className="guide-annotation">Body background</span>
              <h3>Body text</h3>
              <p>Your section titles and paragraphs live here.</p>
              <span className="guide-sample-link" style={{ color: c('link') }}>Body links</span>
              <div className="guide-sample-card" style={{ backgroundColor: c('card'), color: c('cardText'), borderColor: c('accent') }}>
                <span className="guide-annotation">Card background</span>
                <strong>24</strong>
                <h4>Card text</h4>
                <p>Metric and event details, including card links.</p>
              </div>
              <table className="guide-sample-table" style={{ borderColor: c('accent') }}>
                <caption>Data table example</caption>
                <thead><tr>
                  <th scope="col" style={{ backgroundColor: c('accent'), color: c('accentText'), borderColor: c('accent') }}>
                    <span className="guide-annotation">Accent / table header</span>
                    <span className="guide-accent-text">Accent text</span>
                  </th>
                </tr></thead>
                <tbody><tr><td style={{ borderColor: c('accent') }}>Body text on Body background</td></tr></tbody>
              </table>
            </div>
            <div className="guide-sample-footer" style={{ backgroundColor: c('footer'), color: c('footerText') }}>
              <span className="guide-annotation">Footer background</span>
              <h4>Footer text</h4>
              <p>Your organization and closing note.</p>
              <span className="guide-sample-link">Footer link</span>
            </div>
          </div>
        </div>
      </figure>
      <section className="guide-reference" aria-labelledby="guide-reference-title">
        <h3 id="guide-reference-title">Which setting should I change?</h3>
        <p className="help-note">Each shortcut opens its control in Theme &amp; settings. Color choices stay within your palette and preserve text contrast; you may need to change the paired text color before changing a background.</p>
        <div className="guide-role-grid">
          {roleNames.map(role => {
            const color = colors[theme.roles[role]];
            return <article className="guide-role" key={role} aria-labelledby={`guide-role-${role}`}>
              <div className="guide-role-title">
                <span className="color-dot" aria-hidden="true" style={{ backgroundColor: color.hex }} />
                <h4 id={`guide-role-${role}`}>{roleLabels[role]}</h4>
              </div>
              <p>{descriptions[role]}</p>
              <div className="guide-color-value"><span>{color.name}</span><code>{color.hex}</code></div>
              <button type="button" onClick={() => onEdit(role)}>Change {roleLabels[role]}</button>
            </article>;
          })}
        </div>
      </section>
    </div>
  </main>;
}
