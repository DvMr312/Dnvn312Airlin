const slide = document.getElementById("seatSlide");
const departSelect = document.getElementById("depart");
const arriveeSelect = document.getElementById("arrivee");

const countries = [
  "France","États-Unis","Allemagne","Japon","Brésil","Canada","Australie",
  "Italie","Espagne","Chine","Portugal","Belgique","Suisse","Royaume-Uni",
  "Inde","Russie","Mexique","Argentine","Afrique du Sud","Égypte"
];

// petit dictionnaire lat/lng pour pays courants (latitude, longitude)
const countryCoords = {
  "France": [46.2276, 2.2137],
  "États-Unis": [38.0, -97.0],
  "Allemagne": [51.1657, 10.4515],
  "Japon": [36.2048, 138.2529],
  "Brésil": [-14.2350, -51.9253],
  "Canada": [56.1304, -106.3468],
  "Australie": [-25.2744, 133.7751],
  "Italie": [41.8719, 12.5674],
  "Espagne": [40.4637, -3.7492],
  "Chine": [35.8617, 104.1954],
  "Portugal": [39.3999, -8.2245],
  "Belgique": [50.5039, 4.4699],
  "Suisse": [46.8182, 8.2275],
  "Royaume-Uni": [55.3781, -3.4360],
  "Inde": [20.5937, 78.9629],
  "Russie": [61.5240, 105.3188],
  "Mexique": [23.6345, -102.5528],
  "Argentine": [-38.4161, -63.6167],
  "Afrique du Sud": [-30.5595, 22.9375],
  "Égypte": [26.8206, 30.8025]
};

function openSlide() {
    slide.classList.add("open");
}
function closeSlide() {
    slide.classList.remove("open");
}

// Gestion de la sélection de siège
    document.querySelectorAll(".seat").forEach(seat => {
    seat.addEventListener("click", () => {
    document.querySelectorAll(".seat").forEach(s => s.classList.remove("selected"));
    seat.classList.add("selected");
    });
    
});

// Fonction autocomplete
function setupAutocomplete(inputId, suggestionsId) {
  const input = document.getElementById(inputId);
  const suggestionsBox = document.getElementById(suggestionsId);

  input.addEventListener("input", () => {
    const value = input.value.toLowerCase();
    suggestionsBox.innerHTML = ""; // vider les anciennes suggestions

    if (!value) {
      suggestionsBox.style.display = "none";
      return;
    }

    const filtered = countries.filter(country => country.toLowerCase().startsWith(value));
    if (filtered.length === 0) {
      suggestionsBox.style.display = "none";
      return;
    }

    filtered.forEach(country => {
      const div = document.createElement("div");
      div.textContent = country;
      div.addEventListener("click", () => {
        input.value = country;
        suggestionsBox.innerHTML = "";
        suggestionsBox.style.display = "none";
      });
      suggestionsBox.appendChild(div);
    });

    suggestionsBox.style.display = "block";
  });

  // Fermer la liste si on clique en dehors
  document.addEventListener("click", (e) => {
    if (e.target !== input) {
      suggestionsBox.style.display = "none";
    }
  });
}

// Initialisation pour départ et arrivée
setupAutocomplete("depart", "depart-suggestions");
setupAutocomplete("arrivee", "arrivee-suggestions");

// validation + lancement du vol
async function startFlight() {
  const depart = departSelect.value.trim();
  const arrivee = arriveeSelect.value.trim();
  const selectedSeat = document.querySelector(".seat.selected");

  if (!depart) {
    alert("Veuillez sélectionner le pays de départ !");
    return;
  }
  if (!arrivee) {
    alert("Veuillez sélectionner le pays d'arrivée !");
    return;
  }
  if (!selectedSeat) {
    alert("Veuillez sélectionner un siège !");
    return;
  }

  alert(`Vol de ${depart} à ${arrivee}, siège ${selectedSeat.textContent} confirmé !`);
  await showMapAndRoute(depart, arrivee, selectedSeat.textContent);
  closeSlide(); 
}

//MAP + ROUTE avec la tech. Leaflet
let map, routeLine, planeMarker, animInterval;
const overlay = document.getElementById("mapOverlay");
const mapStatus = document.getElementById("mapStatus");

// récupèration de la lat/lng pour un pays
async function getLatLngForCountry(countryName) {
  // normalisation : ignore majuscules/minuscules et accents simples
  const key = Object.keys(countryCoords).find(k => k.toLowerCase() === countryName.toLowerCase());
  if (key) {
    return countryCoords[key];
  }
  // sinon API REST
  try {
    const url = `https://restcountries.com/v3.1/name/${encodeURIComponent(countryName)}?fields=latlng,name`;
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0 && data[0].latlng) {
      return data[0].latlng;
    }
    return null;
  } catch (err) {
    console.error("Erreur REST Countries:", err);
    return null;
  }
}

// Création de la map
function initMap() {
  if (map) return;
  map = L.map('map', { zoomControl: true, attributionControl: true }).setView([20,0], 2);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
}

function latLngToCartesian(lat, lng) {
  const latRad = lat * Math.PI / 180;
  const lngRad = lng * Math.PI / 180;
  const x = Math.cos(latRad) * Math.cos(lngRad);
  const y = Math.cos(latRad) * Math.sin(lngRad);
  const z = Math.sin(latRad);
  return [x, y, z];
}
function cartesianToLatLng(x, y, z) {
  const hyp = Math.sqrt(x*x + y*y);
  const lat = Math.atan2(z, hyp) * 180 / Math.PI;
  const lng = Math.atan2(y, x) * 180 / Math.PI;
  return [lat, lng];
}
function greatCirclePoints(lat1, lon1, lat2, lon2, steps = 180) {
  const v0 = latLngToCartesian(lat1, lon1);
  const v1 = latLngToCartesian(lat2, lon2);
  let dot = v0[0]*v1[0] + v0[1]*v1[1] + v0[2]*v1[2];
  dot = Math.max(-1, Math.min(1, dot));
  const theta = Math.acos(dot);
  const sinTheta = Math.sin(theta);

  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let s0, s1;
    if (sinTheta < 1e-6) { // points très proches -> lerp
      s0 = 1 - t; s1 = t;
    } else {
      s0 = Math.sin((1 - t) * theta) / sinTheta;
      s1 = Math.sin(t * theta) / sinTheta;
    }
    const x = s0 * v0[0] + s1 * v1[0];
    const y = s0 * v0[1] + s1 * v1[1];
    const z = s0 * v0[2] + s1 * v1[2];
    pts.push(cartesianToLatLng(x, y, z));
  }
  return pts;
}
// montre la carte et trace la route (asynchrone)
async function showMapAndRoute(departName, arriveeName, seatLabel) {
  mapStatus.textContent = "Recherche des coordonnées...";
  overlay.classList.add("open");
  overlay.setAttribute("aria-hidden", "false");

  initMap();

  // arrêter animation précédente
  if (animInterval) { clearInterval(animInterval); animInterval = null; }
  if (planeMarker) { map.removeLayer(planeMarker); planeMarker = null; }
  if (routeLine) { map.removeLayer(routeLine); routeLine = null; }

  // récupérer coordonnées
  const coordsDepart = await getLatLngForCountry(departName);
  const coordsArrivee = await getLatLngForCountry(arriveeName);

  if (!coordsDepart) {
    alert(`Impossible de trouver les coordonnées pour "${departName}". Vérifie le nom.`);
    closeMap();
    return;
  }
  if (!coordsArrivee) {
    alert(`Impossible de trouver les coordonnées pour "${arriveeName}". Vérifie le nom.`);
    closeMap();
    return;
  }

  const [lat1, lng1] = coordsDepart;
  const [lat2, lng2] = coordsArrivee;

  mapStatus.textContent = `Traçage de ${departName} → ${arriveeName}...`;

  // points grande-cercle
  const routePts = greatCirclePoints(lat1, lng1, lat2, lng2, 220); // plus = plus lisse

  // convertir en Leaflet LatLng (tableau [lat,lng])
  const routeLatLngs = routePts.map(p => [p[0], p[1]]);

  // tracer la ligne
  routeLine = L.polyline(routeLatLngs, { color: '#0077cc', weight: 3, opacity: 0.85 }).addTo(map);

  // markers départ/arrivée
  L.marker([lat1, lng1]).addTo(map).bindPopup(`${departName}`).openPopup();
  L.marker([lat2, lng2]).addTo(map).bindPopup(`${arriveeName}`);

  map.fitBounds(routeLine.getBounds(), { padding: [50,50] });

  // ajouter le "plane" (marqueur animé)
  planeMarker = L.marker(routeLatLngs[0], { title: 'Avion' }).addTo(map);

  // animer le marker le long de la route
  let idx = 0;
  const speedMs = 30; // ms entre étapes (plus petit = plus rapide)
  animInterval = setInterval(() => {
    idx++;
    if (idx >= routeLatLngs.length) {
      clearInterval(animInterval);
      animInterval = null;
      mapStatus.textContent = `Arrivé à ${arriveeName} — siège ${seatLabel} confirmé ✅`;
      return;
    }
    planeMarker.setLatLng(routeLatLngs[idx]);
    // option : orienter le marker selon vecteur (nécessite icône svg + rotation)
  }, speedMs);

  mapStatus.textContent = `Vol en cours : ${departName} → ${arriveeName} — siège ${seatLabel}`;
}

// fermer la map et stopper animation
function closeMap() {
  overlay.classList.remove("open");
  overlay.setAttribute("aria-hidden", "true");
  mapStatus.textContent = "";
  if (animInterval) { clearInterval(animInterval); animInterval = null; }
  if (planeMarker) { try { map.removeLayer(planeMarker); } catch(e){} planeMarker = null; }
  if (routeLine) { try { map.removeLayer(routeLine); } catch(e){} routeLine = null; }
}