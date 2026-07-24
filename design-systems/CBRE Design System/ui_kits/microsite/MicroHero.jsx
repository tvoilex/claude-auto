/* MicroHero.jsx — Full-viewport hero: architectural photo, protection
   scrim, :: kicker, oversized property name, wide-tracked address. */
function MicroHero({ photo, name, address, kicker }) {
  return (
    <section id="overview" style={heroStyles.hero}>
      <img src={photo} style={heroStyles.photo} alt="" />
      <div style={heroStyles.scrim} />
      <div style={heroStyles.content}>
        <div style={heroStyles.kicker}><span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; {kicker}</div>
        <h1 style={heroStyles.name}>{name}</h1>
        <div style={heroStyles.address}>{address}</div>
      </div>
      <div style={heroStyles.scrollHint}>Scroll&nbsp;&nbsp;&darr;</div>
    </section>
  );
}
const heroStyles = {
  hero: { position: 'relative', height: '100vh', minHeight: 600, overflow: 'hidden', color: '#fff', fontFamily: "'Jost',sans-serif" },
  photo: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' },
  scrim: { position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,.05) 35%, rgba(0,0,0,.65) 100%)' },
  content: { position: 'absolute', left: '5%', right: '5%', bottom: '14%', maxWidth: 900 },
  kicker: { fontSize: 12, letterSpacing: '.22em', textTransform: 'uppercase', marginBottom: 14, opacity: 0.9 },
  name: { fontSize: 'clamp(48px, 7vw, 110px)', fontWeight: 300, lineHeight: 1.0, letterSpacing: '-0.02em', margin: '0 0 18px' },
  address: { fontSize: 14, letterSpacing: '.18em', textTransform: 'uppercase', opacity: 0.85 },
  scrollHint: { position: 'absolute', bottom: 30, right: 36, fontSize: 10, letterSpacing: '.30em', textTransform: 'uppercase', opacity: 0.7 },
};
window.MicroHero = MicroHero;
