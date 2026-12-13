import React, { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Search,
  MapPin,
  Phone,
  AlertCircle,
  Hospital,
  Brain,
  Navigation,
  Crosshair,
  ExternalLink,
  Siren,
} from 'lucide-react';
import { PK_HOTLINES, RESCUE_EMERGENCY, TELE_TABEEB, tel } from '../config/helplines';
import './FindHelp.css';

/* Fix default Leaflet marker icons under Vite */
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const PK_EMERGENCY = {
  number: RESCUE_EMERGENCY,
  tel: tel(RESCUE_EMERGENCY),
  label: `Rescue ${RESCUE_EMERGENCY}`,
  detail: 'Pakistan emergency ambulance & rescue · call now',
};

const PK_CITIES = [
  { name: 'Karachi', lat: 24.8607, lon: 67.0011 },
  { name: 'Lahore', lat: 31.5204, lon: 74.3587 },
  { name: 'Islamabad', lat: 33.6844, lon: 73.0479 },
  { name: 'Rawalpindi', lat: 33.5651, lon: 73.0169 },
  { name: 'Faisalabad', lat: 31.4504, lon: 73.135 },
  { name: 'Peshawar', lat: 34.0151, lon: 71.5249 },
  { name: 'Multan', lat: 30.1575, lon: 71.5249 },
  { name: 'Hyderabad', lat: 25.396, lon: 68.3578 },
  { name: 'Quetta', lat: 30.1798, lon: 66.975 },
];

const haversineKm = (lat1, lon1, lat2, lon2) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const formatDistance = (km) => {
  if (km == null || Number.isNaN(km)) return '';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
};

async function geocodePlace(query) {
  const fetchGeo = async (searchText, countryCode = '') => {
    const q = encodeURIComponent(searchText);
    const cc = countryCode ? `&countrycodes=${countryCode}` : '';
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1${cc}`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );
    if (!res.ok) throw new Error('Geocoding failed');
    const data = await res.json();
    if (!data.length) return null;
    return {
      lat: parseFloat(data[0].lat),
      lon: parseFloat(data[0].lon),
      label: data[0].display_name,
    };
  };

  return (await fetchGeo(`${query}, Pakistan`, 'pk')) || (await fetchGeo(query));
}

const OVERPASS_ENDPOINTS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

function dedupeAndSortPlaces(places) {
  const sorted = places.sort((a, b) => a.distanceKm - b.distanceKm);
  const seen = new Set();
  return sorted
    .filter((p) => {
      const key = `${p.name.toLowerCase()}-${p.lat.toFixed(3)}-${p.lon.toFixed(3)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 20);
}

async function queryOverpass(lat, lon, mode, radius, signal) {
  let filters;

  if (mode === 'emergency') {
    filters = `
      nwr["amenity"="hospital"](around:${radius},${lat},${lon});
      nwr["healthcare"="hospital"](around:${radius},${lat},${lon});
      nwr["amenity"="clinic"]["emergency"="yes"](around:${radius},${lat},${lon});
    `;
  } else {
    filters = `
      nwr["healthcare"="psychiatrist"](around:${radius},${lat},${lon});
      nwr["healthcare"="mental_health"](around:${radius},${lat},${lon});
      nwr["healthcare"="psychotherapist"](around:${radius},${lat},${lon});
      nwr["healthcare:speciality"~"psychiatr|mental|psycholog",i](around:${radius},${lat},${lon});
      nwr["amenity"~"clinic|hospital|doctors"]["name"~"Psychiatr|Mental Health|Psychiatry|Psycholog|روان",i](around:${radius},${lat},${lon});
    `;
  }

  const query = `[out:json][timeout:12];(${filters});out center tags 35;`;
  let lastError = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const timeoutController = new AbortController();
    const onOuterAbort = () => timeoutController.abort();
    signal?.addEventListener('abort', onOuterAbort, { once: true });
    const timer = setTimeout(() => timeoutController.abort(), 13000);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        body: `data=${encodeURIComponent(query)}`,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: timeoutController.signal,
      });

      if (!res.ok) {
        lastError = new Error(`Overpass ${res.status}`);
        continue;
      }

      const data = await res.json();
      if (data.remark && (!data.elements || data.elements.length === 0)) {
        lastError = new Error(data.remark);
        continue;
      }

      const places = (data.elements || [])
        .map((el) => {
          const plat = el.lat ?? el.center?.lat;
          const plon = el.lon ?? el.center?.lon;
          if (plat == null || plon == null) return null;
          const tags = el.tags || {};
          const name =
            tags.name ||
            tags['name:en'] ||
            (mode === 'emergency' ? 'Emergency hospital' : 'Mental health clinic');
          const phone = tags.phone || tags['contact:phone'] || tags['phone:PK'] || null;
          const address =
            [tags['addr:street'], tags['addr:suburb'], tags['addr:city']]
              .filter(Boolean)
              .join(', ') ||
            tags['addr:full'] ||
            tags['addr:district'] ||
            'Address not listed';

          return {
            id: `${el.type}-${el.id}`,
            name,
            phone,
            address,
            lat: plat,
            lon: plon,
            distanceKm: haversineKm(lat, lon, plat, plon),
            type: mode === 'emergency' ? 'hospital' : 'psychiatrist',
            mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${plat},${plon}`,
            callHref: phone ? `tel:${phone.replace(/\s+/g, '')}` : null,
          };
        })
        .filter(Boolean);

      return dedupeAndSortPlaces(places);
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onOuterAbort);
    }
  }

  throw lastError || new Error('Places lookup failed');
}

async function searchNominatimNearby(lat, lon, mode, signal) {
  const latDelta = 0.22; // ~24 km half-span
  const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.2);
  const lonDelta = latDelta / cosLat;
  const viewbox = `${lon - lonDelta},${lat + latDelta},${lon + lonDelta},${lat - latDelta}`;
  const terms = mode === 'emergency' ? ['hospital'] : ['psychiatrist', 'mental health'];

  const collected = [];
  for (const term of terms) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      term
    )}&format=json&limit=20&bounded=1&viewbox=${viewbox}&addressdetails=1`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) continue;
    const rows = await res.json();
    for (const item of rows) {
      const plat = parseFloat(item.lat);
      const plon = parseFloat(item.lon);
      if (Number.isNaN(plat) || Number.isNaN(plon)) continue;
      const parts = (item.display_name || '').split(',').map((s) => s.trim());
      const name = item.name || parts[0] || (mode === 'emergency' ? 'Hospital' : 'Mental health clinic');
      const address = parts.slice(1, 4).join(', ') || item.display_name || 'Address not listed';
      collected.push({
        id: `nom-${item.osm_type || 'n'}-${item.osm_id || `${plat}-${plon}`}`,
        name,
        phone: null,
        address,
        lat: plat,
        lon: plon,
        distanceKm: haversineKm(lat, lon, plat, plon),
        type: mode === 'emergency' ? 'hospital' : 'psychiatrist',
        mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${plat},${plon}`,
        callHref: null,
      });
    }
    if (collected.length >= 8) break;
  }

  return dedupeAndSortPlaces(collected);
}

async function fetchNearbyPlaces(lat, lon, mode, signal) {
  const radius = mode === 'emergency' ? 15000 : 20000;
  try {
    const places = await queryOverpass(lat, lon, mode, radius, signal);
    if (places.length > 0) return places;
  } catch (err) {
    if (err?.name === 'AbortError' && signal?.aborted) throw err;
    // Fall through to Nominatim bounded search when Overpass mirrors are busy
  }

  return searchNominatimNearby(lat, lon, mode, signal);
}

/** Curated Pakistan fallbacks when OSM returns sparse data */
const PK_FALLBACK = {
  psychiatrist: {
    Karachi: [
      { name: 'JPMC Psychiatry Ward', address: 'Jinnah Postgraduate Medical Centre, Karachi', lat: 24.8505, lon: 67.0462, phone: '+922199261300' },
      { name: 'Dow University Psychiatry (Civil Hospital)', address: 'Baba-e-Urdu Road, Karachi', lat: 24.8565, lon: 67.011, phone: null },
      { name: 'Aga Khan University Hospital Psychiatry', address: 'Stadium Road, Karachi', lat: 24.892, lon: 67.0745, phone: '+922134930051' },
    ],
    Lahore: [
      { name: 'Mayo Hospital Psychiatry Department', address: 'Nila Gumbad, Lahore', lat: 31.5704, lon: 74.3152, phone: null },
      { name: 'Services Hospital Psychiatry', address: 'Jail Road, Lahore', lat: 31.538, lon: 74.334, phone: null },
      { name: 'Fountain House Lahore', address: 'Lower Mall, Lahore', lat: 31.561, lon: 74.307, phone: '+924237313951' },
    ],
    Islamabad: [
      { name: 'PIMS Psychiatry Department', address: 'G-8/3, Islamabad', lat: 33.6938, lon: 73.052, phone: '+92519265000' },
      { name: 'Pakistan Institute of Living & Learning', address: 'Islamabad', lat: 33.707, lon: 73.05, phone: null },
    ],
  },
  emergency: {
    Karachi: [
      { name: 'Jinnah Postgraduate Medical Centre (JPMC)', address: 'Rafiqui Shaheed Road, Karachi', lat: 24.8505, lon: 67.0462, phone: RESCUE_EMERGENCY },
      { name: 'Civil Hospital Karachi', address: 'Baba-e-Urdu Road, Karachi', lat: 24.8565, lon: 67.011, phone: RESCUE_EMERGENCY },
      { name: 'Aga Khan University Hospital ER', address: 'Stadium Road, Karachi', lat: 24.892, lon: 67.0745, phone: '+922134930051' },
    ],
    Lahore: [
      { name: 'Mayo Hospital Emergency', address: 'Nila Gumbad, Lahore', lat: 31.5704, lon: 74.3152, phone: RESCUE_EMERGENCY },
      { name: 'Services Hospital Emergency', address: 'Jail Road, Lahore', lat: 31.538, lon: 74.334, phone: RESCUE_EMERGENCY },
      { name: 'Jinnah Hospital Lahore ER', address: 'Faisal Town, Lahore', lat: 31.484, lon: 74.296, phone: RESCUE_EMERGENCY },
    ],
    Islamabad: [
      { name: 'PIMS Emergency', address: 'G-8/3, Islamabad', lat: 33.6938, lon: 73.052, phone: RESCUE_EMERGENCY },
      { name: 'Polyclinic Hospital Emergency', address: 'Sector G-6, Islamabad', lat: 33.715, lon: 73.08, phone: RESCUE_EMERGENCY },
    ],
  },
};

function withFallbacks(places, mode, lat, lon) {
  if (places.length >= 3) return places;
  const bucket = PK_FALLBACK[mode === 'emergency' ? 'emergency' : 'psychiatrist'];

  // Only merge curated fallback contacts if the search center is actually near that city (<= 50 km)
  let nearestCityKey = null;
  let nearestDist = Infinity;
  for (const cityName of Object.keys(bucket)) {
    const cityCoords = PK_CITIES.find((c) => c.name === cityName);
    if (!cityCoords) continue;
    const dist = haversineKm(lat, lon, cityCoords.lat, cityCoords.lon);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearestCityKey = cityName;
    }
  }

  if (!nearestCityKey || nearestDist > 50) {
    return places;
  }

  const extras = (bucket[nearestCityKey] || []).map((p, i) => ({
    id: `fallback-${i}-${p.name}`,
    name: p.name,
    address: p.address,
    lat: p.lat,
    lon: p.lon,
    phone: p.phone,
    distanceKm: haversineKm(lat, lon, p.lat, p.lon),
    type: mode === 'emergency' ? 'hospital' : 'psychiatrist',
    mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`,
    callHref: p.phone ? `tel:${String(p.phone).replace(/\s+/g, '')}` : null,
    fallback: true,
  }));
  const merged = [...places];
  extras.forEach((e) => {
    if (!merged.some((m) => m.name === e.name)) merged.push(e);
  });
  return merged.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 20);
}

function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject({ code: 0, message: 'Geolocation unavailable' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      (err) => {
        // Retry without high-accuracy GPS when unavailable or timed out (common on laptops)
        if (err.code !== 1) {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 300000,
          });
        } else {
          reject(err);
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  });
}

const FindHelp = () => {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('psychiatrist'); // psychiatrist | emergency
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState('');
  const [center, setCenter] = useState({
    lat: 30.3753,
    lon: 69.3451,
    zoom: 5,
    label: 'Detecting your location…',
    isUserLocation: false,
  });
  const [selectedId, setSelectedId] = useState(null);
  const [locating, setLocating] = useState(false);

  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const markersLayer = useRef(null);
  const searchIdRef = useRef(0);
  const initialCenterRef = useRef(center);
  const didAutoLocateRef = useRef(false);
  const abortControllerRef = useRef(null);
  const placesCacheRef = useRef(new Map());

  const ensureMap = useCallback(() => {
    if (!mapRef.current) return null;
    if (!mapInstance.current) {
      const init = initialCenterRef.current;
      mapInstance.current = L.map(mapRef.current, {
        zoomControl: true,
        attributionControl: true,
      }).setView([init.lat, init.lon], init.zoom || 5);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '&copy; OpenStreetMap',
      }).addTo(mapInstance.current);

      markersLayer.current = L.layerGroup().addTo(mapInstance.current);
    }
    return mapInstance.current;
  }, []);

  useEffect(() => {
    ensureMap();
    const t = setTimeout(() => mapInstance.current?.invalidateSize(), 150);
    return () => {
      clearTimeout(t);
    };
  }, [ensureMap]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const map = ensureMap();
    if (!map) return;
    map.setView([center.lat, center.lon], center.zoom || 12);
  }, [center, ensureMap]);

  useEffect(() => {
    const map = ensureMap();
    if (!map || !markersLayer.current) return;

    markersLayer.current.clearLayers();

    if (hasSearched || center.isUserLocation) {
      L.circleMarker([center.lat, center.lon], {
        radius: 8,
        color: '#4F8A5C',
        fillColor: '#6FB087',
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindPopup(center.isUserLocation ? 'Your current location' : 'Your search centre')
        .addTo(markersLayer.current);
    }

    results.forEach((place) => {
      const color = place.type === 'hospital' ? '#D98E5F' : '#6FB087';
      const marker = L.circleMarker([place.lat, place.lon], {
        radius: selectedId === place.id ? 11 : 8,
        color,
        fillColor: color,
        fillOpacity: 0.85,
        weight: selectedId === place.id ? 3 : 2,
      }).bindPopup(
        `<strong>${place.name}</strong><br/>${place.address}<br/>${formatDistance(place.distanceKm)}`
      );
      marker.on('click', () => setSelectedId(place.id));
      marker.addTo(markersLayer.current);
    });
  }, [results, center, selectedId, hasSearched, ensureMap]);

  const runSearch = useCallback(async (searchQuery, searchMode = mode, coords = null) => {
    const requestId = ++searchIdRef.current;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsSearching(true);
    setError('');
    setHasSearched(true);
    setSelectedId(null);

    try {
      let point = coords;
      if (!point) {
        const city = PK_CITIES.find(
          (c) => c.name.toLowerCase() === searchQuery.trim().toLowerCase()
        );
        if (city) {
          point = {
            lat: city.lat,
            lon: city.lon,
            zoom: 12,
            label: `${city.name}, Pakistan`,
            isUserLocation: false,
          };
        } else {
          point = await geocodePlace(searchQuery.trim());
        }
      }

      if (requestId !== searchIdRef.current) return;

      if (!point) {
        setError('Could not find that place. Try another city or area name.');
        setResults([]);
        return;
      }

      const resolvedPoint = { ...point, zoom: point.zoom || 12 };
      setCenter(resolvedPoint);

      const cacheKey = `${resolvedPoint.lat.toFixed(2)},${resolvedPoint.lon.toFixed(2)},${searchMode}`;
      let places = placesCacheRef.current.get(cacheKey);
      if (!places) {
        places = await fetchNearbyPlaces(
          resolvedPoint.lat,
          resolvedPoint.lon,
          searchMode,
          controller.signal
        );
        if (requestId !== searchIdRef.current) return;
        places = withFallbacks(places, searchMode, resolvedPoint.lat, resolvedPoint.lon);
        if (places.length > 0) {
          placesCacheRef.current.set(cacheKey, places);
        }
      }

      setResults(places);
      if (places[0]) setSelectedId(places[0].id);
    } catch (err) {
      if (err?.name === 'AbortError' || requestId !== searchIdRef.current) return;
      console.error(err);

      if (coords) {
        const resolvedPoint = { ...coords, zoom: coords.zoom || 13 };
        setCenter(resolvedPoint);
        const fallbackPlaces = withFallbacks([], searchMode, resolvedPoint.lat, resolvedPoint.lon);
        setResults(fallbackPlaces);
        setError(
          fallbackPlaces.length
            ? 'Live map lookup had trouble connecting. Showing curated contacts near your area.'
            : 'Could not reach the map directory right now. Please try again or use the helplines above.'
        );
      } else {
        const city = PK_CITIES.find((c) =>
          (searchQuery || '').toLowerCase().includes(c.name.toLowerCase())
        );
        if (city) {
          const point = {
            lat: city.lat,
            lon: city.lon,
            zoom: 12,
            label: `${city.name}, Pakistan`,
            isUserLocation: false,
          };
          setCenter(point);
          setResults(withFallbacks([], searchMode, point.lat, point.lon));
          setError('Search had trouble connecting. Showing curated contacts for your city.');
        } else {
          setResults([]);
          setError('Could not reach the map directory right now. Please check your connection and try again.');
        }
      }
    } finally {
      if (requestId === searchIdRef.current) {
        setIsSearching(false);
        setTimeout(() => mapInstance.current?.invalidateSize(), 200);
      }
    }
  }, [mode]);

  const locateUser = useCallback(async (targetMode = mode, { silent = false } = {}) => {
    if (!navigator.geolocation) {
      if (silent) {
        setCenter((prev) => ({ ...prev, label: 'Select a city or click Near me' }));
      } else {
        setError('Location is not available on this device.');
      }
      return;
    }

    const startSearchId = searchIdRef.current;
    setLocating(true);
    if (!silent) setError('');

    try {
      const pos = await getCurrentPosition();
      if (searchIdRef.current !== startSearchId) {
        setLocating(false);
        return;
      }

      const point = {
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        zoom: 13,
        label: 'Your current location',
        isUserLocation: true,
      };
      setQuery('Near me');
      setLocating(false);
      runSearch('Near me', targetMode, point);
    } catch (err) {
      setLocating(false);
      if (searchIdRef.current !== startSearchId) return;

      if (silent) {
        setCenter((prev) =>
          prev.label === 'Detecting your location…'
            ? { ...prev, label: 'Select a city or click Near me' }
            : prev
        );
        return;
      }
      setError(
        err?.code === 1
          ? 'Location access was denied. Allow location permission in your browser, or pick a city.'
          : 'Could not read your location. Allow location access or pick a city.'
      );
    }
  }, [mode, runSearch]);

  useEffect(() => {
    if (didAutoLocateRef.current) return;
    didAutoLocateRef.current = true;
    locateUser('psychiatrist', { silent: true });
    // Run once on mount to auto-detect current location
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === 'near me') {
      locateUser(mode);
      return;
    }
    runSearch(trimmed, mode);
  };

  const handleModeChange = (next) => {
    setMode(next);
    if (hasSearched && center) {
      runSearch(query || center.label, next, center);
    }
  };

  const nearest = results[0];
  const seekEmergencyHref = PK_EMERGENCY.tel;

  return (
    <div className="find-help-container page-enter-active">
      <header className="find-help-header">
        <div>
          <p className="fh-eyebrow">Pakistan · Find Help</p>
          <h1>Real support, near you</h1>
          <p>
            Psychiatrists and emergency hospitals across Pakistan — plus one-tap
            Rescue {RESCUE_EMERGENCY} when you need immediate help. AI is not a doctor.
          </p>
        </div>
      </header>

      {/* SEEK HELP — primary emergency action */}
      <section className="seek-help-banner" aria-label="Emergency seek help">
        <div className="seek-help-copy">
          <div className="seek-help-icon">
            <Siren size={22} strokeWidth={1.75} />
          </div>
          <div>
            <h2>Seek emergency help</h2>
            <p>
              In a medical or psychiatric emergency, call Rescue <strong>{RESCUE_EMERGENCY}</strong> now.
              {nearest?.type === 'hospital' && (
                <> Nearest mapped hospital: <strong>{nearest.name}</strong> ({formatDistance(nearest.distanceKm)}).</>
              )}
            </p>
          </div>
        </div>
        <div className="seek-help-actions">
          <a className="seek-call-btn" href={seekEmergencyHref}>
            <Phone size={18} />
            Call {RESCUE_EMERGENCY} now
          </a>
          <button
            type="button"
            className="seek-hospitals-btn"
            onClick={() => {
              setMode('emergency');
              if (hasSearched && center) {
                runSearch(query || center.label, 'emergency', center);
              } else if (query.trim() && query.trim().toLowerCase() !== 'near me') {
                runSearch(query.trim(), 'emergency');
              } else {
                locateUser('emergency');
              }
            }}
          >
            <Hospital size={16} />
            Nearest emergency hospitals
          </button>
        </div>
      </section>

      {/* Pakistan hotlines */}
      <section className="hotlines-strip" aria-label="Pakistan emergency and mental health contacts">
        <div className="hotlines-label">
          <AlertCircle size={18} />
          <span>Pakistan emergency &amp; mental health contacts</span>
        </div>
        <div className="hotlines-grid">
          {PK_HOTLINES.map((line) => (
            <a
              key={line.name}
              href={line.href}
              className={`hotline-card ${line.urgent ? 'urgent' : ''}`}
            >
              <Phone size={16} />
              <div>
                <strong>{line.name}</strong>
                <span>{line.detail}</span>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* Mode + search */}
      <div className="search-section soft-panel">
        <div className="mode-toggle" role="tablist" aria-label="Search type">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'psychiatrist'}
            className={mode === 'psychiatrist' ? 'active' : ''}
            onClick={() => handleModeChange('psychiatrist')}
          >
            <Brain size={15} /> Psychiatrists nearby
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'emergency'}
            className={mode === 'emergency' ? 'active' : ''}
            onClick={() => handleModeChange('emergency')}
          >
            <Hospital size={15} /> Emergency hospitals
          </button>
        </div>

        <form onSubmit={handleSubmit} className="search-form">
          <div className="search-input-wrapper">
            <MapPin size={18} className="search-icon" />
            <input
              type="text"
              placeholder="City in Pakistan (e.g. Lahore, Karachi, Islamabad)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="City in Pakistan"
            />
          </div>
          <button
            type="button"
            className="locate-btn"
            onClick={() => locateUser(mode)}
            disabled={locating}
            title="Use my location"
          >
            {locating ? <span className="spinner small" /> : <Crosshair size={16} />}
            Near me
          </button>
          <button
            type="submit"
            className="search-btn"
            disabled={isSearching || !query.trim()}
          >
            {isSearching ? <span className="spinner small" /> : <><Search size={16} /> Search Pakistan</>}
          </button>
        </form>

        <div className="city-chips" aria-label="Quick cities">
          {PK_CITIES.map((city) => (
            <button
              key={city.name}
              type="button"
              className={`city-chip ${query === city.name ? 'active' : ''}`}
              onClick={() => {
                setQuery(city.name);
                runSearch(city.name, mode, {
                  lat: city.lat,
                  lon: city.lon,
                  label: `${city.name}, Pakistan`,
                });
              }}
            >
              {city.name}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="fh-error" role="status">
          {error}
        </p>
      )}

      <div className="content-layout">
        <div className="map-section soft-panel">
          <div className="map-toolbar">
            <span>
              <Navigation size={14} /> {center.label || 'Pakistan'}
            </span>
            <span className="map-mode-tag">
              {mode === 'emergency' ? 'Emergency hospitals' : 'Psychiatrists'}
            </span>
          </div>
          <div className="map-container" ref={mapRef} />
        </div>

        <div className="results-section">
          {hasSearched && (
            <div className="results-header">
              <h3>
                {isSearching
                  ? 'Searching…'
                  : error && results.length === 0
                    ? 'Directory temporarily busy'
                    : `${results.length} ${mode === 'emergency' ? 'emergency hospitals' : 'psychiatry / mental health'} near you`}
              </h3>
            </div>
          )}

          <div className="results-list">
            {isSearching ? (
              [1, 2, 3].map((i) => (
                <div key={i} className="professional-card skeleton soft-panel">
                  <div className="skeleton-line title" />
                  <div className="skeleton-line subtitle" />
                  <div className="skeleton-line text" />
                </div>
              ))
            ) : hasSearched && results.length > 0 ? (
              results.map((place, index) => (
                <div
                  key={place.id}
                  className={`professional-card soft-panel ${selectedId === place.id ? 'selected' : ''} ${place.type === 'hospital' ? 'is-hospital' : ''}`}
                  onClick={() => {
                    setSelectedId(place.id);
                    mapInstance.current?.setView([place.lat, place.lon], 14);
                  }}
                >
                  <div className="prof-info">
                    <div className="prof-header">
                      <h3>
                        {index === 0 && <span className="nearest-tag">Nearest</span>}
                        {place.name}
                      </h3>
                      <span className="distance">{formatDistance(place.distanceKm)}</span>
                    </div>
                    <p className="specialty">
                      {place.type === 'hospital' ? 'Emergency hospital' : 'Psychiatrist / mental health'}
                    </p>
                    <p className="address">{place.address}</p>
                  </div>

                  <div className="prof-actions">
                    {place.type === 'hospital' ? (
                      <a className="contact-btn primary" href={PK_EMERGENCY.tel}>
                        <Phone size={15} /> Call {RESCUE_EMERGENCY}
                      </a>
                    ) : place.callHref ? (
                      <a className="contact-btn primary" href={place.callHref}>
                        <Phone size={15} /> Call clinic
                      </a>
                    ) : (
                      <a className="contact-btn primary" href={tel(TELE_TABEEB)}>
                        <Phone size={15} /> Call {TELE_TABEEB}
                      </a>
                    )}
                    <a
                      className="contact-btn secondary"
                      href={place.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink size={15} /> Directions
                    </a>
                  </div>
                </div>
              ))
            ) : hasSearched ? (
              <div className="no-results soft-panel">
                <p>No places found nearby. Try another Pakistan city or call {RESCUE_EMERGENCY} / {TELE_TABEEB}.</p>
              </div>
            ) : (
              <div className="pre-search-state soft-panel">
                <p>Pick a Pakistan city or use Near me to load psychiatrists and hospitals on the map.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <p className="fh-disclaimer">
        Contacts are for Pakistan only. In immediate danger, dial <a href={tel(RESCUE_EMERGENCY)}>{RESCUE_EMERGENCY}</a>.
        Map data from OpenStreetMap — always confirm open hours by phone.
      </p>
    </div>
  );
};

export default FindHelp;
