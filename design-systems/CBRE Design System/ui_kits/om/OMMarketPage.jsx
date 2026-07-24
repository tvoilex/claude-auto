/* OMMarketPage.jsx — Submarket overview with key stats and a bar chart.
   Chart uses CBRE Green for the primary series (the chart-accent palette
   is reserved for multi-series data). */
function OMMarketPage({ market, stats, bars }) {
  const max = Math.max(...bars.map((b) => b.value));
  return (
    <div style={mkStyles.page}>
      <header style={mkStyles.header}>
        <span><span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; MARKET OVERVIEW</span>
        <span>05&nbsp; / &nbsp;{market} Submarket</span>
      </header>

      <div style={mkStyles.body}>
        <div>
          <h2 style={mkStyles.h2}>{market}</h2>
          <p style={mkStyles.lead}>The {market} submarket has demonstrated sustained absorption and rental growth, supported by a deep employer base and constrained new supply.</p>

          <div style={mkStyles.statGrid}>
            {stats.map((s) => (
              <div key={s.label} style={mkStyles.stat}>
                <div style={mkStyles.statLabel}>{s.label}</div>
                <div style={mkStyles.statValue}>{s.value}</div>
                <div style={mkStyles.statTrend}>{s.trend}</div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div style={mkStyles.chartTitle}>Avg. Asking Rent &middot; PSF / Year</div>
          <div style={mkStyles.chart}>
            {bars.map((b) => (
              <div key={b.year} style={mkStyles.col}>
                <div style={{ ...mkStyles.bar, height: `${(b.value / max) * 100}%` }} />
                <div style={mkStyles.colVal}>${b.value}</div>
                <div style={mkStyles.colYear}>{b.year}</div>
              </div>
            ))}
          </div>
          <div style={mkStyles.legend}>
            <span style={{ color: '#818A8F' }}>Source:</span>&nbsp; CBRE Research, Q4
          </div>
        </div>
      </div>

      <footer style={mkStyles.footer}>
        <span>&copy;2011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable.</span>
        <span>Page&nbsp; 10</span>
      </footer>
    </div>
  );
}

const mkStyles = {
  page: { position: 'relative', width: '100%', aspectRatio: '11/8.5', background: '#fff', padding: '30px 36px 22px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', fontFamily: "'Jost',sans-serif", color: '#00011F' },
  header: { display: 'flex', justifyContent: 'space-between', fontSize: 11, letterSpacing: '.18em', textTransform: 'uppercase', color: '#818A8F', paddingBottom: 12, borderBottom: '1px solid #EAEAEA' },
  body: { display: 'grid', gridTemplateColumns: '1fr 1.1fr', gap: 32, paddingTop: 22, flex: 1 },
  h2: { fontSize: 34, fontWeight: 300, margin: '0 0 8px', letterSpacing: '-0.01em' },
  lead: { fontSize: 13, color: '#5C5C5C', lineHeight: 1.5, marginBottom: 24, maxWidth: 380 },
  statGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 },
  stat: { borderTop: '2px solid #006A4D', paddingTop: 10 },
  statLabel: { fontSize: 9, letterSpacing: '.16em', textTransform: 'uppercase', color: '#818A8F' },
  statValue: { fontSize: 26, fontWeight: 300, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.01em' },
  statTrend: { fontSize: 10, color: '#69BE28', fontWeight: 500, letterSpacing: '.04em' },
  chartTitle: { fontSize: 11, letterSpacing: '.14em', textTransform: 'uppercase', color: '#818A8F', marginBottom: 12 },
  chart: { display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14, height: 260, alignItems: 'end' },
  col: { display: 'flex', flexDirection: 'column', alignItems: 'stretch', height: '100%' },
  bar: { background: '#006A4D', marginTop: 'auto' },
  colVal: { fontSize: 11, fontWeight: 500, fontVariantNumeric: 'tabular-nums', textAlign: 'center', marginTop: 6 },
  colYear: { fontSize: 10, color: '#818A8F', textAlign: 'center', letterSpacing: '.06em' },
  legend: { fontSize: 10, marginTop: 14, letterSpacing: '.04em' },
  footer: { display: 'flex', justifyContent: 'space-between', fontSize: 8, color: '#818A8F', borderTop: '1px solid #EAEAEA', paddingTop: 8, marginTop: 14 },
};

window.OMMarketPage = OMMarketPage;
