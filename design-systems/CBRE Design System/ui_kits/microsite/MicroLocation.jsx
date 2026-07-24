/* MicroLocation.jsx — Dark location band: a schematic map panel beside a
   copy column. Uses rich black as the premium "flip" surface. */
function MicroLocation({ address, neighborhood }) {
  return (
    <section id="location" style={locStyles.wrap}>
      <div style={locStyles.map}>
        <div style={locStyles.grid} />
        <div style={locStyles.pin}>
          <span style={locStyles.dot} />
        </div>
        <img src="../../assets/cropped-c-reverse.svg" style={locStyles.croppedC} alt="" />
      </div>
      <div style={locStyles.copy}>
        <div style={locStyles.marker}><span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; LOCATION</div>
        <h2 style={locStyles.h2}>{neighborhood}</h2>
        <p style={locStyles.addr}>{address}</p>
        <p style={locStyles.body}>Positioned along the 101 Corridor with immediate freeway access, a deep executive-housing base, and a diverse regional employer pool across healthcare, biotech, and financial services.</p>
        <div style={locStyles.stats}>
          <div style={locStyles.stat}><div style={locStyles.sv}>6&nbsp;min</div><div style={locStyles.sl}>to US-101</div></div>
          <div style={locStyles.stat}><div style={locStyles.sv}>18&nbsp;min</div><div style={locStyles.sl}>to LAX Van Nuys</div></div>
          <div style={locStyles.stat}><div style={locStyles.sv}>1,200+</div><div style={locStyles.sl}>residential units within 1 mi</div></div>
        </div>
      </div>
    </section>
  );
}
const locStyles = {
  wrap: { display: 'grid', gridTemplateColumns: '1fr 1fr', background: '#00011F', color: '#fff', fontFamily: "'Jost',sans-serif" },
  map: { position: 'relative', minHeight: 460, background: 'linear-gradient(135deg,#0b1c2c,#12324a)', overflow: 'hidden' },
  grid: { position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(rgba(255,255,255,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.06) 1px, transparent 1px)', backgroundSize: '40px 40px' },
  pin: { position: 'absolute', left: '46%', top: '44%', width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  dot: { width: 16, height: 16, borderRadius: '50%', background: '#69BE28', boxShadow: '0 0 0 8px rgba(105,190,40,.25)' },
  croppedC: { position: 'absolute', right: '-6%', bottom: '-18%', width: '38%' },
  copy: { padding: '72px 8% 72px 64px', display: 'flex', flexDirection: 'column', justifyContent: 'center' },
  marker: { fontSize: 12, letterSpacing: '.22em', textTransform: 'uppercase', color: 'rgba(255,255,255,.6)', marginBottom: 18 },
  h2: { fontSize: 48, fontWeight: 300, margin: '0 0 10px', letterSpacing: '-0.01em' },
  addr: { fontSize: 13, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,.7)', margin: '0 0 20px' },
  body: { fontSize: 15, lineHeight: 1.6, color: 'rgba(255,255,255,.82)', maxWidth: 460, margin: '0 0 32px' },
  stats: { display: 'flex', gap: 44 },
  stat: { borderTop: '2px solid #69BE28', paddingTop: 10 },
  sv: { fontSize: 26, fontWeight: 300, fontVariantNumeric: 'tabular-nums' },
  sl: { fontSize: 11, letterSpacing: '.06em', color: 'rgba(255,255,255,.6)', marginTop: 4 },
};
window.MicroLocation = MicroLocation;
