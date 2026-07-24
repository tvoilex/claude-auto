/* OMSectionDivider.jsx — Tab-divider page between OM sections.
   Per the 2011 guide, landscape OMs use tab dividers with a green
   vertical bar and the section name; here the Cropped C fills the
   upper-right as the dominant graphic. */
function OMSectionDivider({ number, title, kicker }) {
  return (
    <div style={dividerStyles.page}>
      <img src="../../assets/cropped-c-light.svg" style={dividerStyles.croppedC} alt="" />
      <div style={dividerStyles.bar} />
      <div style={dividerStyles.content}>
        <div style={dividerStyles.number}>{String(number).padStart(2, '0')}</div>
        <div style={dividerStyles.kicker}>
          <span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; {kicker || 'SECTION'}
        </div>
        <h2 style={dividerStyles.title}>{title}</h2>
      </div>
      <img src="../../assets/cbre-logo.svg" style={dividerStyles.logo} alt="CBRE" />
    </div>
  );
}

const dividerStyles = {
  page: { position: 'relative', width: '100%', aspectRatio: '11/8.5', background: '#fff', overflow: 'hidden', fontFamily: "'Jost',sans-serif", color: '#00011F' },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 8, background: '#006A4D' },
  croppedC: { position: 'absolute', right: '-10%', top: '-14%', width: '48%' },
  content: { position: 'absolute', left: '10%', top: '50%', transform: 'translateY(-50%)', maxWidth: '70%' },
  number: { fontSize: 120, fontWeight: 300, lineHeight: 1, color: '#69BE28', letterSpacing: '-0.04em', marginBottom: 20 },
  kicker: { fontSize: 12, letterSpacing: '.22em', textTransform: 'uppercase', color: '#818A8F', marginBottom: 8 },
  title: { fontSize: 48, fontWeight: 300, lineHeight: 1.05, margin: 0, letterSpacing: '-0.01em' },
  logo: { position: 'absolute', bottom: 30, right: 36, height: 24 },
};

window.OMSectionDivider = OMSectionDivider;
