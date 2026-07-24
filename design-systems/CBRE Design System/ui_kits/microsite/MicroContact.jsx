/* MicroContact.jsx — Closing contact section + CTA, with the reliability
   disclaimer in fine print at the foot. */
function MicroContact({ team }) {
  return (
    <section id="contact" style={ctStyles.wrap}>
      <div style={ctStyles.marker}><span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; CONTACT</div>
      <h2 style={ctStyles.h2}>For more information, please contact:</h2>

      <div style={ctStyles.grid}>
        {team.map((p) => (
          <div key={p.email} style={ctStyles.person}>
            <div style={{ ...ctStyles.av, backgroundImage: `url(${p.avatar})` }} />
            <div style={ctStyles.name}>{p.name}</div>
            <div style={ctStyles.title}>{p.title}</div>
            <div style={ctStyles.line}>T {p.phone}</div>
            <div style={ctStyles.line}>{p.email}</div>
          </div>
        ))}
      </div>

      <div style={ctStyles.ctaRow}>
        <button style={ctStyles.cta}>Download Offering Memorandum</button>
        <span style={ctStyles.web}>www.cbre.com/saint-charles-plaza</span>
      </div>

      <footer style={ctStyles.foot}>
        <img src="../../assets/cbre-logo.svg" style={{ height: 22 }} alt="CBRE" />
        <p style={ctStyles.fine}>&copy;2011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable. While we do not doubt its accuracy, we have not verified it and make no guarantee, warranty or representation about it. It is your responsibility to independently confirm its accuracy and completeness.</p>
      </footer>
    </section>
  );
}
const ctStyles = {
  wrap: { padding: '90px 5% 40px', maxWidth: 1280, margin: '0 auto', fontFamily: "'Jost',sans-serif", color: '#00011F' },
  marker: { fontSize: 12, letterSpacing: '.22em', textTransform: 'uppercase', color: '#818A8F', marginBottom: 18 },
  h2: { fontSize: 40, fontWeight: 300, margin: '0 0 44px', letterSpacing: '-0.01em' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 28 },
  person: { borderTop: '2px solid #006A4D', paddingTop: 18 },
  av: { width: 84, height: 84, backgroundSize: 'cover', backgroundPosition: 'center', filter: 'grayscale(1)', marginBottom: 14 },
  name: { fontSize: 17, fontWeight: 700, lineHeight: 1.1 },
  title: { fontSize: 11, color: '#818A8F', letterSpacing: '.06em', margin: '4px 0 12px' },
  line: { fontSize: 12, lineHeight: 1.6, fontVariantNumeric: 'tabular-nums' },
  ctaRow: { display: 'flex', alignItems: 'center', gap: 24, marginTop: 56, paddingTop: 28, borderTop: '1px solid #EAEAEA' },
  cta: { background: '#006A4D', color: '#fff', border: 0, padding: '15px 26px', fontSize: 12, letterSpacing: '.16em', textTransform: 'uppercase', fontFamily: "'Jost',sans-serif", cursor: 'pointer' },
  web: { fontSize: 12, letterSpacing: '.14em', textTransform: 'uppercase', color: '#818A8F' },
  foot: { display: 'flex', gap: 28, alignItems: 'flex-start', marginTop: 48, paddingTop: 20, borderTop: '1px solid #EAEAEA' },
  fine: { fontSize: 10, lineHeight: 1.5, color: '#818A8F', margin: 0, maxWidth: 900 },
};
window.MicroContact = MicroContact;
