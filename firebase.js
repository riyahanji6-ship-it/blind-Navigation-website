import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-app.js";
import {
  getFirestore, collection, addDoc, doc, getDoc, getDocs,
  updateDoc, query, where, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.7.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCT-jT95VPkdaFfjhOyQGxzAJ_NcxK4F8c",
  authDomain: "blind-nav-80e78.firebaseapp.com",
  databaseURL: "https://blind-nav-80e78-default-rtdb.firebaseio.com",
  projectId: "blind-nav-80e78",
  storageBucket: "blind-nav-80e78.firebasestorage.app",
  messagingSenderId: "529352002356",
  appId: "1:529352002356:web:75562418ef91672c42f361",
  measurementId: "G-549K7KLEB3"
};
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

/* ===================== USERS ===================== */
window.dbCreateUser = async function(name) {
  const docRef = await addDoc(collection(db, "users"), {
    name: name,
    created_at: serverTimestamp()
  });
  return docRef.id;
};

/* ===================== PLACES ===================== */
window.dbAddPlace = async function(placeName, latitude, longitude, placeType, address) {
  const docRef = await addDoc(collection(db, "places"), {
    place_name: placeName,
    latitude: latitude,
    longitude: longitude,
    place_type: placeType,
    address: address
  });
  return docRef.id;
};

window.dbGetAllPlaces = async function() {
  const snapshot = await getDocs(collection(db, "places"));
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
};

/* ===================== HISTORY ===================== */
window.dbAddHistory = async function(userId, placeId, travelMode, duration, distance, routeTaken, audioGuidanceUsed) {
  const docRef = await addDoc(collection(db, "history"), {
    user_id: userId,
    place_id: placeId,
    visited_at: serverTimestamp(),
    travel_mode: travelMode,
    duration: duration,
    distance: distance,
    route_taken: routeTaken,
    audio_guidance_used: audioGuidanceUsed,
    last_visited: serverTimestamp()
  });
  return docRef.id;
};

/* ===================== SESSION ===================== */
window.dbStartSession = async function(startPlaceId) {
  const docRef = await addDoc(collection(db, "sessions"), {
    started_at: serverTimestamp(),
    ended_at: null,
    start_place_id: startPlaceId || null,
    end_place_id: null
  });
  return docRef.id;
};

window.dbEndSession = async function(sessionId, endPlaceId) {
  if (!sessionId) return;
  await updateDoc(doc(db, "sessions", sessionId), {
    ended_at: serverTimestamp(),
    end_place_id: endPlaceId || null
  });
};

/* ===================== DETECTED OBJECT ===================== */
window.dbLogDetectedObject = async function(objLabel, distanceM, wasAlerted) {
  const docRef = await addDoc(collection(db, "detectedObjects"), {
    obj_label: objLabel,
    distance_m: distanceM,
    detected_at: serverTimestamp(),
    was_alerted: wasAlerted
  });
  return docRef.id;
};

/* ===================== HAZARD MEMORY ===================== */
window.dbAddHazard = async function(locationLat, locationLongitude, hazardType, expiresAt) {
  const docRef = await addDoc(collection(db, "hazardMemory"), {
    location_lat: locationLat,
    location_longitude: locationLongitude,
    hazard_type: hazardType,
    is_active: true,
    expires_at: expiresAt
  });
  return docRef.id;
};

/* ===================== TRANSPORT LOG ===================== */
window.dbAddTransportLog = async function(vehicleType, stopName, destination, distance) {
  const docRef = await addDoc(collection(db, "transportLog"), {
    vehicle_type: vehicleType,
    stop_name: stopName,
    destination: destination,
    distance: distance
  });
  return docRef.id;
};

/* ===================== READ HELPERS (Recents / History UI) ===================== */
// These power the "Recent" list on the Where-to? screen and the
// Activity History screen — they read back what dbAddHistory /
// dbLogDetectedObject already wrote to Firestore.

window.dbGetUserHistory = async function(userId) {
  const q = query(collection(db, "history"), where("user_id", "==", userId));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
};

window.dbGetPlace = async function(placeId) {
  if (!placeId) return null;
  const snap = await getDoc(doc(db, "places", placeId));
  return snap.exists() ? { id: placeId, ...snap.data() } : null;
};

window.dbGetAllPlacesMap = async function() {
  const snapshot = await getDocs(collection(db, "places"));
  const map = {};
  snapshot.docs.forEach(d => { map[d.id] = d.data(); });
  return map;
};

window.dbGetRecentDetections = async function(limitCount) {
  const snapshot = await getDocs(collection(db, "detectedObjects"));
  const all = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
  // Sort newest-first client-side (avoids needing a Firestore composite index)
  all.sort(function(a, b) {
    const am = a.detected_at && a.detected_at.toMillis ? a.detected_at.toMillis() : 0;
    const bm = b.detected_at && b.detected_at.toMillis ? b.detected_at.toMillis() : 0;
    return bm - am;
  });
  return limitCount ? all.slice(0, limitCount) : all;
};

/* ===================== SOS ===================== */
// dbLogSOSEvent is called directly by sos-queue.js (both when an SOS is
// triggered online, and when a queued offline event gets synced back).
window.dbLogSOSEvent = async function(eventData) {
  const docRef = await addDoc(collection(db, "sosEvents"), {
    timestamp: eventData.timestamp || Date.now(),
    lat: eventData.lat != null ? eventData.lat : null,
    lng: eventData.lng != null ? eventData.lng : null,
    accuracy: eventData.accuracy != null ? eventData.accuracy : null,
    logged_at: serverTimestamp()
  });
  return docRef.id;
};

// Emergency contact number — stored in Firestore (not localStorage) so it
// persists across devices/sessions the same way the rest of the app does.
window.dbSaveSosContact = async function(phoneNumber) {
  const docRef = await addDoc(collection(db, "sosContact"), {
    phone: phoneNumber,
    saved_at: serverTimestamp()
  });
  return docRef.id;
};

window.dbGetSosContact = async function() {
  const snapshot = await getDocs(collection(db, "sosContact"));
  let latest = null, latestMs = -1;
  snapshot.docs.forEach(d => {
    const data = d.data();
    const ms = data.saved_at && data.saved_at.toMillis ? data.saved_at.toMillis() : 0;
    if (ms >= latestMs) { latestMs = ms; latest = data.phone; }
  });
  return latest;
};

console.log("Firestore functions ready: dbCreateUser, dbAddPlace, dbAddHistory, dbStartSession, dbEndSession, dbLogDetectedObject, dbAddHazard, dbAddTransportLog, dbGetUserHistory, dbGetPlace, dbGetAllPlacesMap, dbGetRecentDetections, dbLogSOSEvent, dbSaveSosContact, dbGetSosContact");
