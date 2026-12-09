// ── src/pages/admin/GNDivisionMapPage.js ────────────────────────────────────
// MVP map view of GN division centroids, for admins to see geographic spread
// without needing a GIS tool. No API key — OpenStreetMap tiles.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import GNDivisionSearch from '../../components/GNDivisionSearch';
import { adminAPI } from '../../services/api';

// CRA doesn't bundle Leaflet's default marker images through its normal
// asset pipeline — point at the package's own files explicitly.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: require('leaflet/dist/images/marker-icon-2x.png'),
  iconUrl: require('leaflet/dist/images/marker-icon.png'),
  shadowUrl: require('leaflet/dist/images/marker-shadow.png'),
});

const SRI_LANKA_CENTER = [7.8731, 80.7718];
const DEFAULT_ZOOM = 8;
const SELECTED_ZOOM = 14;

// Imperative pan/zoom — react-leaflet's declarative <MapContainer center>
// only applies on first mount, so a later selection needs the map instance.
function FlyToSelected({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position) map.flyTo(position, SELECTED_ZOOM, { duration: 0.8 });
  }, [position, map]);
  return null;
}

export default function GNDivisionMapPage() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState(null);
  const [districts, setDistricts] = useState([]);
  const [selectedDistrict, setSelectedDistrict] = useState('All Districts');
  const [status, setStatus] = useState('loading'); // loading | success | error
  const [selected, setSelected] = useState(null); // { position, divisionId }
  const [selectedLabel, setSelectedLabel] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const markerRefs = useRef({});

  useEffect(() => {
    let currentRequest = true;
    setStatus('loading');
    setOverview(null);
    setSelectionError('');
    adminAPI.getDistrictOverview(selectedDistrict, { summaryOnly: selectedDistrict === 'All Districts' })
      .then((r) => {
        if (!currentRequest) return;
        setOverview(r.data?.data || null);
        setDistricts(r.data?.data?.districts || []);
        setStatus(r.data?.data ? 'success' : 'error');
      })
      .catch(() => {
        if (currentRequest) setStatus('error');
      });
    return () => { currentRequest = false; };
  }, [selectedDistrict]);

  const markers = useMemo(
    () => (overview?.divisions || []).filter((p) => typeof p.centerLat === 'number' && typeof p.centerLon === 'number'),
    [overview]
  );

  const handleSelectDivision = (id, _label, division) => {
    if (!id) {
      setSelected(null);
      setSelectedLabel('');
      setSelectionError('');
      return;
    }
    if (!division) return;
    if (typeof division.centerLat !== 'number' || typeof division.centerLon !== 'number') {
      setSelected(null);
      setSelectedLabel(division.divisionName || _label || '');
      setSelectionError('This division has no complete centroid and cannot be focused on the map.');
      return;
    }
    if (typeof division.district !== 'string' || !division.district.trim()) {
      setSelected(null);
      setSelectedLabel(division.divisionName || _label || '');
      setSelectionError('This division has no authoritative district mapping and cannot be placed under a district heading.');
      return;
    }
    setSelectionError('');
    setSelectedLabel(division.divisionName || _label || '');
    const position = [division.centerLat, division.centerLon];
    setSelected({ position, divisionId: id });
    if (division.district !== selectedDistrict) {
      setOverview(null);
      setStatus('loading');
      setSelectedDistrict(division.district);
    }
  };

  useEffect(() => {
    if (!selected?.divisionId || !markers.some((marker) => marker._id === selected.divisionId)) return undefined;
    const timer = setTimeout(() => markerRefs.current[selected.divisionId]?.openPopup(), 850);
    return () => clearTimeout(timer);
  }, [markers, selected]);

  const changeDistrict = (event) => {
    setSelected(null);
    setSelectedLabel('');
    setSelectionError('');
    setOverview(null);
    setStatus('loading');
    setSelectedDistrict(event.target.value);
  };

  return (
    <div className="page-shell" style={{ background: '#08182e' }}>
      <div className="main-area" style={{ background: '#08182e' }}>
        <div style={topbar}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button onClick={() => navigate('/admin/dashboard')} style={backBtn}>← Dashboard</button>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.18em', color: 'rgba(255,255,255,0.3)' }}>
              GN DIVISION FINDER
            </span>
          </div>
          {status === 'success' && overview?.summary && (
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>
              {overview.summary.totalDivisions.toLocaleString()} divisions
              {typeof overview.summary.citizens === 'number' && ` · ${overview.summary.citizens.toLocaleString()} citizens`}
            </span>
          )}
        </div>

        <div className="page-content" style={{ padding: 0 }}>
          <div style={{ padding: '20px 24px 0' }}>
            <div className="gn-map-finder">
              <div className="gn-map-finder-heading">
                <div>
                  <span className="gn-map-eyebrow">EXPLORE SRI LANKA</span>
                  <h1>Find a GN division</h1>
                  <p>Select a district and search by GN division name or code. Choose a result to locate it on the map.</p>
                </div>
                {selectedLabel && <span className="gn-map-selected">Viewing {selectedLabel}</span>}
              </div>
              <div className="gn-map-finder-fields">
              <label className="gn-map-field-label">
                <span className="gn-map-field-caption">1 · DISTRICT</span>
                <select value={selectedDistrict} onChange={changeDistrict} style={{ ...districtSelect, minHeight: 47 }}>
                  <option value="All Districts">All Districts</option>
                  {districts.map((district) => <option key={district} value={district}>{district}</option>)}
                </select>
              </label>
              <div className="gn-map-search-field">
                <label htmlFor="map-gn-division-search" className="gn-map-field-label"><span className="gn-map-field-caption">2 · GN DIVISION</span></label>
                <GNDivisionSearch
                  key={selectedDistrict}
                  inputId="map-gn-division-search"
                  selectedLabel={selectedLabel}
                  district={selectedDistrict === 'All Districts' ? undefined : selectedDistrict}
                  appearance="dark"
                  hint={selectedDistrict === 'All Districts' ? 'Search across all districts' : `Searching within ${selectedDistrict}`}
                  onSelect={handleSelectDivision}
                />
              </div>
              </div>
            </div>
            <div className="gn-map-overview-heading">
              <div>
                <span className="gn-map-eyebrow">MAP OVERVIEW</span>
                <h2>{selectedDistrict}</h2>
              </div>
              {status === 'success' && overview?.summary && <span className="gn-map-overview-count">{overview.summary.totalDivisions.toLocaleString()} GN divisions</span>}
            </div>
            {selectionError && <div role="alert" style={{ ...noteStyle, color: '#fca5a5', marginBottom: 8 }}>{selectionError}</div>}
            <div style={noteStyle}>
              Divisions are grouped only by their authoritative GNDivision district mapping. Divisions without a district value are excluded, not inferred. Map markers show approximate centroids, not surveyed GN office locations.
            </div>
          </div>

          {status === 'loading' && <div style={centerMsg} role="status">Loading {selectedDistrict} overview…</div>}
          {status === 'error' && <div style={{ ...centerMsg, color: '#fca5a5' }} role="alert">Could not load the {selectedDistrict} overview. Try changing the district or refresh.</div>}

          {status === 'success' && overview?.summary?.unmappedDivisionCount > 0 && (
            <div style={{ ...noteStyle, margin: '12px 24px' }} role="status">
              {overview.summary.unmappedDivisionCount} GN division(s) have no authoritative district mapping and are excluded from this overview.
            </div>
          )}

          {status === 'success' && selectedDistrict === 'All Districts' && (
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(200px,1fr))', gap:12, margin:'12px 24px 24px' }}>
              {(overview?.districtSummaries || []).map(item => (
                <button key={item.district} onClick={() => setSelectedDistrict(item.district)} style={{ ...districtSelect, textAlign:'left', cursor:'pointer' }}>
                  <strong>{item.district}</strong>
                  <div style={{ fontSize:12, color:'rgba(255,255,255,0.6)', marginTop:4 }}>{item.totalDivisions.toLocaleString()} GN divisions · {item.divisionsWithCentroids.toLocaleString()} mapped</div>
                </button>
              ))}
            </div>
          )}

          {status === 'success' && selectedDistrict !== 'All Districts' && overview?.divisions?.length === 0 && (
            <div style={{ ...centerMsg, margin: '12px 24px', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12 }} role="status">
              No GN divisions are mapped to {selectedDistrict}.
            </div>
          )}

          {status === 'success' && markers.length > 0 && (
            <div style={{ height: 'calc(100vh - 220px)', margin: '12px 24px', borderRadius: 12, overflow: 'hidden' }}>
              <MapContainer center={SRI_LANKA_CENTER} zoom={DEFAULT_ZOOM} style={{ height: '100%', width: '100%' }}>
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {selected && <FlyToSelected position={selected.position} />}
                <MarkerClusterGroup chunkedLoading>
                  {markers.map((p) => (
                    <Marker
                      key={p._id}
                      position={[p.centerLat, p.centerLon]}
                      ref={(ref) => { if (ref) markerRefs.current[p._id] = ref; }}
                    >
                      <Popup>
                        <div style={{ fontSize: 13, lineHeight: 1.5 }}>
                          <strong>{p.divisionName}</strong><br />
                          Code: {p.divisionCode || '—'}<br />
                          DS Division: {p.dsDivision || '—'}<br />
                          District: {p.district || '—'}<br />
                          Province: {p.province || '—'}<br />
                          Active GN officer: {p.activeOfficer ? p.officerName || 'Yes' : 'No'}<br />
                          Citizens: {p.citizens}
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                </MarkerClusterGroup>
              </MapContainer>
            </div>
          )}

          {status === 'success' && overview?.divisions?.length > 0 && (
            <div style={{ margin: '0 24px 24px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 18 }}>
              <h2 style={{ color: '#fff', fontSize: 18, margin: '0 0 12px' }}>{selectedDistrict} divisions</h2>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', color: 'rgba(255,255,255,0.72)', fontSize: 13 }}>
                  <thead><tr>{['Division','Code','DS Division','Active GN','Citizens','Map'].map((heading) => <th key={heading} style={districtTableHead}>{heading}</th>)}</tr></thead>
                  <tbody>
                    {overview.divisions.map((division) => (
                      <tr key={division._id}>
                        <td style={districtTableCell}>{division.divisionName}</td>
                        <td style={{ ...districtTableCell, fontFamily: 'monospace' }}>{division.divisionCode}</td>
                        <td style={districtTableCell}>{division.dsDivision || '—'}</td>
                        <td style={districtTableCell}>{division.activeOfficer ? division.officerName || 'Yes' : 'No'}</td>
                        <td style={districtTableCell}>{division.citizens}</td>
                        <td style={districtTableCell}>{division.centerLat == null || division.centerLon == null ? 'Centroid missing' : 'Plotted'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const topbar = {
  height: 64, background: 'rgba(0,0,0,0.4)', borderBottom: '1px solid rgba(255,255,255,0.05)',
  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
  padding: '0 24px', position: 'sticky', top: 0, zIndex: 100, backdropFilter: 'blur(10px)',
};
const backBtn = {
  background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
  color: 'rgba(255,255,255,0.7)', borderRadius: 6, padding: '6px 12px', fontSize: 13, cursor: 'pointer',
};
const noteStyle = {
  fontSize: 12, color: 'rgba(255,255,255,0.4)', lineHeight: 1.5, maxWidth: 720,
  background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)',
  borderRadius: 8, padding: '10px 14px',
};
const centerMsg = {
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  height: 300, color: 'rgba(255,255,255,0.4)', fontSize: 14,
};
const districtSelect = {
  minWidth: 220, padding: '9px 12px', borderRadius: 7,
  border: '1px solid rgba(255,255,255,0.18)', background: '#10233e',
  color: '#fff', fontSize: 14,
};
const districtTableHead = {
  padding: '10px 12px', textAlign: 'left', color: 'rgba(255,255,255,0.44)',
  borderBottom: '1px solid rgba(255,255,255,0.1)', fontSize: 11, letterSpacing: '0.08em',
};
const districtTableCell = {
  padding: '11px 12px', borderBottom: '1px solid rgba(255,255,255,0.07)',
};
