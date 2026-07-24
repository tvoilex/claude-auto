/* BrochureBack.jsx — Back page of the flyer: amenities checklist, a
   schematic location panel, and the full broker team + disclaimer. */
function BrochureBack({ amenities, location, team }) {
  return (
    <div style={brBkStyles.page}>
      <div style={brBkStyles.head}>
        <div style={brBkStyles.marker}><span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; PROPERTY DETAIL</div>
        <img src="../../assets/cbre-logo.svg" style={{ height: 20 }} alt="CBRE" />
      </div>

      <h3 style={brBkStyles.h3}>Building Amenities</h3>
      <div style={brBkStyles.amenGrid}>
        {amenities.map((a) => (
          <div key={a} style={brBkStyles.amen}><span style={brBkStyles.tick}>&mdash;</span> {a}</div>
        ))}
      </div>

      <h3 style={brBkStyles.h3}>Location</h3>
      <div style={brBkStyles.map}>
        <div style={brBkStyles.mapGrid} />
        <span style={brBkStyles.pin} />
        <div style={brBkStyles.mapAddr}>{location}</div>
      </div>

      <h3 style={brBkStyles.h3}>Exclusively Listed By</h3>
      <div style={brBkStyles.team}>
        {team.map((p) => (
          <div key={p.email} style={brBkStyles.person}>
            <div style={brBkStyles.pName}>{p.name}</div>
            <div style={brBkStyles.pTitle}>{p.title}</div>
            <div style={brBkStyles.pLine}>{p.phone}</div>
            <div style={brBkStyles.pLine}>{p.email}</div>
          </div>
        ))}
      </div>

      <footer style={brBkStyles.foot}>
        <span>&copy;2011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable. While we do not doubt its accuracy, we have not verified it and make no guarantee, warranty or representation about it.</span>
        <span>www.cbre.com</span>
      </footer>
    </div>
  );
}

const brBkStyles = {
  page: { width: '100%', aspectRatio: '8.5/11', background: '#fff', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', padding: '26px 30px 12px', fontFamily: "'Jost',sans-serif", color: '#00011F', overflow: 'hidden' },
  head: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 14, borderBottom: '1px solid #EAEAEA' },
  marker: { fontSize: 11, letterSpacing: '.20em', textTransform: 'uppercase', color: '#818A8F' },
  h3: { fontSize: 10, letterSpacing: '.22em', textTransform: 'uppercase', fontWeight: 500, color: '#006A4D', margin: '20px 0 10px', paddingBottom: 6, borderBottom: '2px solid #006A4D' },
  amenGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 20px' },
  amen: { fontSize: 12, lineHeight: 1.5 },
  tick: { color: '#69BE28', fontWeight: 700, marginRight: 4 },
  map: { position: 'relative', height: 150, background: 'linear-gradient(135deg,#0b1c2c,#12324a)', overflow: 'hidden' },
  mapGrid: { position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px)', backgroundSize: '28px 28px' },
  pin: { position: 'absolute', left: '48%', top: '46%', width: 14, height: 14, borderRadius: '50%', background: '#69BE28', boxShadow: '0 0 0 6px rgba(105,190,40,.3)' },
  mapAddr: { position: 'absolute', left: 14, bottom: 12, color: '#fff', fontSize: 11, letterSpacing: '.08em' },
  team: { display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 18 },
  person: { borderTop: '2px solid #006A4D', paddingTop: 10 },
  pName: { fontSize: 13, fontWeight: 700, lineHeight: 1.1 },
  pTitle: { fontSize: 10, color: '#818A8F', letterSpacing: '.04em', margin: '3px 0 8px' },
  pLine: { fontSize: 11, lineHeight: 1.5, fontVariantNumeric: 'tabular-nums' },
  foot: { display: 'flex', justifyContent: 'space-between', gap: 24, marginTop: 'auto', paddingTop: 8, borderTop: '1px solid #EAEAEA', fontSize: 7, color: '#818A8F' },
};

window.BrochureBack = BrochureBack;
