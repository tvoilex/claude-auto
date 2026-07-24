/* OMFinancialPage.jsx — Five-year pro forma / NOI summary spread. */
function OMFinancialPage({ rows, summary }) {
  return (
    <div style={finStyles.page}>
      <header style={finStyles.header}>
        <span><span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; FINANCIAL ANALYSIS</span>
        <span>03&nbsp; / &nbsp;Pro Forma Summary</span>
      </header>

      <h2 style={finStyles.h2}>Five-Year Net Operating Income</h2>
      <p style={finStyles.lead}>Stabilized cash flow underwritten on in-place leases plus market-rate renewals at expiration.</p>

      <table style={finStyles.table}>
        <thead>
          <tr>
            <th style={finStyles.thFirst}>Line Item</th>
            {['Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5'].map((y) => (
              <th key={y} style={finStyles.th}>{y}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} style={r.bold ? finStyles.trBold : null}>
              <td style={finStyles.tdLabel}>{r.label}</td>
              {r.values.map((v, i) => (
                <td key={i} style={r.bold ? finStyles.tdValueBold : finStyles.tdValue}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div style={finStyles.summary}>
        {summary.map((s) => (
          <div key={s.label} style={finStyles.sumBlock}>
            <div style={finStyles.sumLabel}>{s.label}</div>
            <div style={finStyles.sumValue}>{s.value}</div>
          </div>
        ))}
      </div>

      <footer style={finStyles.footer}>
        <span>&copy;2011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable.</span>
        <span>Page&nbsp; 6</span>
      </footer>
    </div>
  );
}

const finStyles = {
  page: { position: 'relative', width: '100%', aspectRatio: '11/8.5', background: '#fff', padding: '30px 36px 22px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', fontFamily: "'Jost',sans-serif", color: '#00011F' },
  header: { display: 'flex', justifyContent: 'space-between', fontSize: 11, letterSpacing: '.18em', textTransform: 'uppercase', color: '#818A8F', paddingBottom: 12, borderBottom: '1px solid #EAEAEA' },
  h2: { fontSize: 28, fontWeight: 300, margin: '24px 0 4px', letterSpacing: '-0.01em' },
  lead: { fontSize: 12, color: '#818A8F', marginBottom: 16 },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 11, marginBottom: 18 },
  thFirst: { textAlign: 'left', padding: '8px 6px', borderBottom: '2px solid #00011F', fontSize: 9, letterSpacing: '.14em', textTransform: 'uppercase', color: '#818A8F' },
  th: { textAlign: 'right', padding: '8px 6px', borderBottom: '2px solid #00011F', fontSize: 9, letterSpacing: '.14em', textTransform: 'uppercase', color: '#818A8F' },
  tdLabel: { padding: '7px 6px', borderBottom: '1px solid #EAEAEA' },
  tdValue: { padding: '7px 6px', borderBottom: '1px solid #EAEAEA', textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
  trBold: { background: '#F5F5F5' },
  tdValueBold: { padding: '7px 6px', borderBottom: '1px solid #EAEAEA', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: '#006A4D' },
  summary: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1, background: '#EAEAEA', border: '1px solid #EAEAEA', marginTop: 'auto' },
  sumBlock: { background: '#fff', padding: '12px 14px' },
  sumLabel: { fontSize: 9, letterSpacing: '.16em', textTransform: 'uppercase', color: '#818A8F' },
  sumValue: { fontSize: 22, fontWeight: 300, marginTop: 2, color: '#006A4D', fontVariantNumeric: 'tabular-nums' },
  footer: { display: 'flex', justifyContent: 'space-between', fontSize: 8, color: '#818A8F', borderTop: '1px solid #EAEAEA', paddingTop: 8, marginTop: 14 },
};

window.OMFinancialPage = OMFinancialPage;
