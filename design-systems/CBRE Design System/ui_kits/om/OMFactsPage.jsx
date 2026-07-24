/* OMFactsPage.jsx — Property facts + financial summary spread. */
function OMFactsPage({ photo, name, address, facts, financials }) {
  return (
    <div style={factsStyles.page}>
      <header style={factsStyles.header}>
        <span><span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; THE OFFERING</span>
        <span>02&nbsp; / &nbsp;Property Highlights</span>
      </header>

      <div style={factsStyles.body}>
        <div style={factsStyles.left}>
          <img src={photo} style={factsStyles.photo} alt="" />
          <div style={factsStyles.caption}>{name} &middot; {address}</div>
        </div>

        <div style={factsStyles.right}>
          <h3 style={factsStyles.h3}>The Property</h3>
          <table style={factsStyles.table}>
            <tbody>
              {facts.map(([k, v]) => (
                <tr key={k}><td style={factsStyles.tdK}>{k}</td><td style={factsStyles.tdV}>{v}</td></tr>
              ))}
            </tbody>
          </table>

          <h3 style={{ ...factsStyles.h3, marginTop: 24 }}>Financial Summary</h3>
          <table style={factsStyles.table}>
            <tbody>
              {financials.map(([k, v]) => (
                <tr key={k}><td style={factsStyles.tdK}>{k}</td><td style={factsStyles.tdV}>{v}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <footer style={factsStyles.footer}>
        <span>&copy;2011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable. While we do not doubt its accuracy, we have not verified it.</span>
        <span>Page&nbsp; 4</span>
      </footer>
    </div>
  );
}

const factsStyles = {
  page: { position: 'relative', width: '100%', aspectRatio: '11/8.5', background: '#fff', padding: '30px 36px 22px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', fontFamily: "'Jost',sans-serif", color: '#00011F' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, letterSpacing: '.18em', textTransform: 'uppercase', color: '#818A8F', paddingBottom: 12, borderBottom: '1px solid #EAEAEA' },
  body: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, paddingTop: 22, flex: 1 },
  left: { display: 'flex', flexDirection: 'column' },
  photo: { width: '100%', aspectRatio: '4/3', objectFit: 'cover' },
  caption: { fontSize: 11, color: '#818A8F', letterSpacing: '.04em', marginTop: 8 },
  right: {},
  h3: { fontSize: 11, letterSpacing: '.22em', textTransform: 'uppercase', fontWeight: 500, color: '#006A4D', margin: '0 0 10px', paddingBottom: 8, borderBottom: '2px solid #006A4D' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  tdK: { padding: '8px 0', borderBottom: '1px solid #EAEAEA', color: '#818A8F', letterSpacing: '.04em', width: '52%' },
  tdV: { padding: '8px 0', borderBottom: '1px solid #EAEAEA', fontWeight: 500, fontVariantNumeric: 'tabular-nums', textAlign: 'right' },
  footer: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: 8, color: '#818A8F', borderTop: '1px solid #EAEAEA', paddingTop: 8, marginTop: 14, gap: 24 },
};

window.OMFactsPage = OMFactsPage;
