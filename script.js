const slide = document.getElementById("seatSlide");
const departSelect = document.getElementById("depart");
const arriveeSelect = document.getElementById("arrivee");

const countries = ["France", "Portugal"];

// petit dictionnaire lat/lng pour pays courants
const countryCoords = {
  "France": [46.2276, 2.2137],
  "Portugal": [39.3999, -8.2245]
};

function openSlide() { slide.classList.add("open"); }
function closeSlide() { slide.classList.remove("open"); }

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
    suggestionsBox.innerHTML = "";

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

  document.addEventListener("click", (e) => {
    if (e.target !== input) {
      suggestionsBox.style.display = "none";
    }
  });
}

// Initialisation autocomplete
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

// MAP + ROUTE
let map, routeLine, planeMarker, animInterval;
const overlay = document.getElementById("mapOverlay");
const mapStatus = document.getElementById("mapStatus");

// récupération de la lat/lng uniquement via dictionnaire
async function getLatLngForCountry(countryName) {
  // On travaille uniquement avec ton dictionnaire local
  if (countryCoords[countryName]) {
    return countryCoords[countryName];
  }

  // Si le pays n'existe pas dans ton dictionnaire
  console.warn("Pays non trouvé dans le dictionnaire:", countryName);
  return null;
}


// Création de la map
function initMap() {
  if (map) return;
  map = L.map('map', { zoomControl: true, attributionControl: true }).setView([20, 0], 2);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
}

// Conversion pour trajectoire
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
    if (sinTheta < 1e-6) {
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

// montre la carte et trace la route
async function showMapAndRoute(departName, arriveeName, seatLabel) {
  mapStatus.textContent = "Recherche des coordonnées...";
  overlay.classList.add("open");
  overlay.setAttribute("aria-hidden", "false");

  initMap();

  if (animInterval) { clearInterval(animInterval); animInterval = null; }
  if (planeMarker) { map.removeLayer(planeMarker); planeMarker = null; }
  if (routeLine) { map.removeLayer(routeLine); routeLine = null; }

  const coordsDepart = await getLatLngForCountry(departName);
  const coordsArrivee = await getLatLngForCountry(arriveeName);

  if (!coordsDepart || !coordsArrivee) {
    alert("Impossible de trouver les coordonnées !");
    closeMap();
    return;
  }

  const [lat1, lng1] = coordsDepart;
  const [lat2, lng2] = coordsArrivee;

  mapStatus.textContent = `Traçage de ${departName} → ${arriveeName}...`;

  const routePts = greatCirclePoints(lat1, lng1, lat2, lng2, 220);
  const routeLatLngs = routePts.map(p => [p[0], p[1]]);

  routeLine = L.polyline(routeLatLngs, { color: '#0077cc', weight: 3, opacity: 0.85 }).addTo(map);

  L.marker([lat1, lng1]).addTo(map).bindPopup(`${departName}`).openPopup();
  L.marker([lat2, lng2]).addTo(map).bindPopup(`${arriveeName}`);

  map.fitBounds(routeLine.getBounds(), { padding: [50, 50] });

  planeMarker = L.marker(routeLatLngs[0], { title: 'Avion' }).addTo(map);

  let idx = 0;
  const speedMs = 30;
  animInterval = setInterval(() => {
    idx++;
    if (idx >= routeLatLngs.length) {
      clearInterval(animInterval);
      animInterval = null;
      mapStatus.textContent = `Arrivé à ${arriveeName} — siège ${seatLabel} confirmé ✅`;
      return;
    }
    planeMarker.setLatLng(routeLatLngs[idx]);
  }, speedMs);

  mapStatus.textContent = `Vol en cours : ${departName} → ${arriveeName} — siège ${seatLabel}`;
}

// fermer la map
function closeMap() {
  overlay.classList.remove("open");
  overlay.setAttribute("aria-hidden", "true");
  mapStatus.textContent = "";
  if (animInterval) { clearInterval(animInterval); animInterval = null; }
  if (planeMarker) { try { map.removeLayer(planeMarker); } catch(e){} planeMarker = null; }
  if (routeLine) { try { map.removeLayer(routeLine); } catch(e){} routeLine = null; }
}
