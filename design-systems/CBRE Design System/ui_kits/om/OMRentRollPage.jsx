/* OMRentRollPage.jsx — Tenant rent roll table. */
function OMRentRollPage({ tenants, totals }) {
  return (
    <div style={rrStyles.page}>
      <header style={rrStyles.header}>
        <span><span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; TENANT PROFILE</span>
        <span>04&nbsp; / &nbsp;Rent Roll</span>
      </header>

      <h2 style={rrStyles.h2}>Rent Roll</h2>
      <p style={rrStyles.lead}>As of the date of this Memorandum. Subject to confirmation by buyer.</p>

      <table style={rrStyles.table}>
        <thead>
          <tr>
            <th style={rrStyles.th}>Tenant</th>
            <th style={rrStyles.th}>Suite</th>
            <th style={rrStyles.thR}>SF</th>
            <th style={rrStyles.thR}>% NRA</th>
            <th style={rrStyles.thR}>Base Rent PSF</th>
            <th style={rrStyles.thR}>Annual Rent</th>
            <th style={rrStyles.th}>Lease Exp.</th>
          </tr>
        </thead>
        <tbody>
          {tenants.map((t) => (
            <tr key={t.suite}>
              <td style={rrStyles.td}>{t.name}</td>
              <td style={rrStyles.td}>{t.suite}</td>
              <td style={rrStyles.tdR}>{t.sf}</td>
              <td style={rrStyles.tdR}>{t.pct}</td>
              <td style={rrStyles.tdR}>{t.psf}</td>
              <td style={rrStyles.tdR}>{t.annual}</td>
              <td style={rrStyles.td}>{t.exp}</td>
            </tr>
          ))}
          <tr style={rrStyles.totalRow}>
            <td style={rrStyles.tdTot} colSpan={2}>Total / Average</td>
            <td style={rrStyles.tdTotR}>{totals.sf}</td>
            <td style={rrStyles.tdTotR}>{totals.pct}</td>
            <td style={rrStyles.tdTotR}>{totals.psf}</td>
            <td style={rrStyles.tdTotR}>{totals.annual}</td>
            <td style={rrStyles.tdTot}>WALT {totals.walt}</td>
          </tr>
        </tbody>
      </table>

      <footer style={rrStyles.footer}>
        <span>&copy;2011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable.</span>
        <span>Page&nbsp; 8</span>
      </footer>
    </div>
  );
}

const rrStyles = {
  page: { position: 'relative', width: '100%', aspectRatio: '11/8.5', background: '#fff', padding: '30px 36px 22px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', fontFamily: "'Jost',sans-serif", color: '#00011F' },
  header: { display: 'flex', justifyContent: 'space-between', fontSize: 11, letterSpacing: '.18em', textTransform: 'uppercase', color: '#818A8F', paddingBottom: 12, borderBottom: '1px solid #EAEAEA' },
  h2: { fontSize: 28, fontWeight: 300, margin: '24px 0 4px', letterSpacing: '-0.01em' },
  lead: { fontSize: 12, color: '#818A8F', marginBottom: 16 },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 11 },
  th: { textAlign: 'left', padding: '8px 6px', borderBottom: '2px solid #00011F', fontSize: 9, letterSpacing: '.14em', textTransform: 'uppercase', color: '#818A8F' },
  thR: { textAlign: 'right', padding: '8px 6px', borderBottom: '2px solid #00011F', fontSize: 9, letterSpacing: '.14em', textTransform: 'uppercase', color: '#818A8F' },
  td: { padding: '7px 6px', borderBottom: '1px solid #EAEAEA' },
  tdR: { padding: '7px 6px', borderBottom: '1px solid #EAEAEA', textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
  totalRow: { background: '#F5F5F5' },
  tdTot: { padding: '9px 6px', borderTop: '2px solid #006A4D', fontWeight: 700, color: '#006A4D' },
  tdTotR: { padding: '9px 6px', borderTop: '2px solid #006A4D', fontWeight: 700, color: '#006A4D', textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
  footer: { display: 'flex', justifyContent: 'space-between', fontSize: 8, color: '#818A8F', borderTop: '1px solid #EAEAEA', paddingTop: 8, marginTop: 'auto' },
};

window.OMRentRollPage = OMRentRollPage;
