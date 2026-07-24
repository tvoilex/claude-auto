/* MicroFacts.jsx — The at-a-glance facts band under the hero.
   Four hairline-separated stat cells with big light numerals. */
function MicroFacts({ facts }) {
  return (
    <section style={factStyles.wrap}>
      <div style={factStyles.marker}><span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; THE OFFERING</div>
      <div style={factStyles.grid}>
        {facts.map((f) => (
          <div key={f.label} style={factStyles.cell}>
            <div style={factStyles.value}>{f.value}</div>
            <div style={factStyles.label}>{f.label}</div>
            <div style={factStyles.unit}>{f.unit}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
const factStyles = {
  wrap: { padding: '80px 5% 72px', maxWidth: 1280, margin: '0 auto', fontFamily: "'Jost',sans-serif", color: '#00011F' },
  marker: { fontSize: 12, letterSpacing: '.22em', textTransform: 'uppercase', color: '#818A8F', marginBottom: 32 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0, borderTop: '1px solid #EAEAEA' },
  cell: { padding: '28px 24px 0', borderRight: '1px solid #EAEAEA' },
  value: { fontSize: 56, fontWeight: 300, lineHeight: 1, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums', color: '#006A4D' },
  label: { fontSize: 11, letterSpacing: '.18em', textTransform: 'uppercase', marginTop: 14 },
  unit: { fontSize: 12, color: '#818A8F', marginTop: 4 },
};
window.MicroFacts = MicroFacts;
