/* MicroNav.jsx — Fixed top nav that goes from transparent-over-hero to
   a blurred white bar on scroll (the only place the brand permits
   backdrop-blur per README). Swaps to the reversed wordmark over the hero. */
function MicroNav({ propertyName }) {
  const [scrolled, setScrolled] = React.useState(false);
  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <nav style={{ ...microNavStyles.nav, background: scrolled ? 'rgba(255,255,255,.92)' : 'transparent', borderBottom: scrolled ? '1px solid #EAEAEA' : '1px solid transparent', backdropFilter: scrolled ? 'blur(8px)' : 'none', color: scrolled ? '#00011F' : '#fff' }}>
      <img src={scrolled ? '../../assets/cbre-logo.svg' : '../../assets/cbre-logo-reverse.svg'} style={{ height: 22 }} alt="CBRE" />
      <div style={microNavStyles.title}>{propertyName}</div>
      <div style={microNavStyles.links}>
        <a style={{ color: 'inherit' }} href="#overview">Overview</a>
        <a style={{ color: 'inherit' }} href="#gallery">Gallery</a>
        <a style={{ color: 'inherit' }} href="#location">Location</a>
        <a style={{ color: 'inherit' }} href="#contact">Contact</a>
        <button style={microNavStyles.cta}>Download OM</button>
      </div>
    </nav>
  );
}
const microNavStyles = {
  nav: { position: 'fixed', top: 0, left: 0, right: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 36px', zIndex: 50, transition: 'all 200ms cubic-bezier(.2,.7,.2,1)', fontFamily: "'Jost',sans-serif" },
  title: { fontSize: 11, letterSpacing: '.20em', textTransform: 'uppercase' },
  links: { display: 'flex', gap: 28, alignItems: 'center', fontSize: 12, letterSpacing: '.10em', textTransform: 'uppercase' },
  cta: { background: '#006A4D', color: '#fff', border: 0, padding: '10px 18px', fontSize: 11, letterSpacing: '.16em', textTransform: 'uppercase', fontFamily: "'Jost',sans-serif", cursor: 'pointer' },
};
window.MicroNav = MicroNav;
