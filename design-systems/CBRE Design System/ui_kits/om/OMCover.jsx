/* OMCover.jsx — Cover page of an Offering Memorandum.
   Full-bleed architectural photo with the wordmark reversed out of the
   lower right and the :: section marker upper-left. Models the 2011
   guide's Capital Markets OM cover (p.21): "Property Name / ADDRESS /
   :: A CLASS A ... INVESTMENT OPPORTUNITY / Capital Markets | Group". */
function OMCover({ photo, propertyName, address, kicker, group }) {
  return (
    <div style={omCoverStyles.page}>
      <img src={photo} style={omCoverStyles.photo} alt="" />
      <div style={omCoverStyles.scrim} />

      {/* Top-left :: marker */}
      <div style={omCoverStyles.markerTL}>
        <span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; OFFERING MEMORANDUM
      </div>

      {/* Top-right vertical divisional strap */}
      <div style={omCoverStyles.strap}>
        C&nbsp;O&nbsp;M&nbsp;M&nbsp;E&nbsp;R&nbsp;C&nbsp;I&nbsp;A&nbsp;L &nbsp;
        R&nbsp;E&nbsp;A&nbsp;L &nbsp; E&nbsp;S&nbsp;T&nbsp;A&nbsp;T&nbsp;E
      </div>

      {/* Lower-left content block */}
      <div style={omCoverStyles.content}>
        <div style={{ ...omCoverStyles.markerTL, position: 'static', marginBottom: 14 }}>
          <span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; {kicker || 'A CLASS A INVESTMENT OPPORTUNITY'}
        </div>
        <div style={omCoverStyles.address}>{address}</div>
        <h1 style={omCoverStyles.name}>{propertyName}</h1>
        <div style={omCoverStyles.group}>Capital Markets&nbsp; |&nbsp; {group || 'Institutional Group'}</div>
      </div>

      {/* Bottom-right wordmark */}
      <img src="../../assets/cbre-logo-reverse.svg" style={omCoverStyles.logo} alt="CBRE" />

      {/* Cropped C watermark, lower-right corner */}
      <img src="../../assets/cropped-c-reverse.svg" style={omCoverStyles.croppedC} alt="" />
    </div>
  );
}

const omCoverStyles = {
  page: { position: 'relative', width: '100%', aspectRatio: '11/8.5', background: '#000', overflow: 'hidden', color: '#fff', fontFamily: "'Jost',sans-serif" },
  photo: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' },
  scrim: { position: 'absolute', inset: 0, background: 'linear-gradient(135deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,.15) 50%, rgba(0,106,77,.45) 100%)' },
  markerTL: { position: 'absolute', top: 30, left: 36, fontSize: 11, letterSpacing: '.20em', textTransform: 'uppercase', color: '#fff', fontWeight: 500, zIndex: 3 },
  strap: { position: 'absolute', top: 30, right: 36, fontSize: 9, letterSpacing: '.30em', textTransform: 'uppercase', color: 'rgba(255,255,255,.85)', fontWeight: 500, zIndex: 3 },
  content: { position: 'absolute', left: 36, right: 36, bottom: '18%', zIndex: 3 },
  address: { fontSize: 13, letterSpacing: '.18em', textTransform: 'uppercase', opacity: 0.85, marginBottom: 6 },
  name: { fontSize: 64, fontWeight: 300, lineHeight: 1, letterSpacing: '-0.01em', margin: '0 0 18px' },
  group: { fontSize: 11, letterSpacing: '.18em', textTransform: 'uppercase', opacity: 0.85 },
  logo: { position: 'absolute', bottom: 30, right: 36, height: 34, zIndex: 4 },
  croppedC: { position: 'absolute', right: '-8%', bottom: '-30%', width: '46%', zIndex: 2 },
};

window.OMCover = OMCover;
