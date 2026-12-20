import { addDoc, collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

const GUEST_PREFIX = "vex_guest_";

export function clearGuestSessionData() {
  if (typeof window === "undefined") return;
  Object.keys(sessionStorage)
    .filter((key) => key.startsWith(GUEST_PREFIX))
    .forEach((key) => sessionStorage.removeItem(key));
}

export function hasGuestSessionData() {
  if (typeof window === "undefined") return false;
  try {
    const scripts = JSON.parse(sessionStorage.getItem("vex_guest_scripts") || "[]");
    if (Array.isArray(scripts) && scripts.length > 0) return true;

    const comps = JSON.parse(sessionStorage.getItem("vex_guest_competitions") || "[]");
    if (Array.isArray(comps) && comps.length > 0) return true;

    const teams = JSON.parse(sessionStorage.getItem("vex_guest_teams") || "[]");
    if (Array.isArray(teams) && teams.length > 0) return true;

    if (sessionStorage.getItem("vex_guest_scouting_my_team")) return true;

    return Object.keys(sessionStorage).some(
      (key) =>
        key.startsWith("vex_guest_team_messages_") ||
        key.startsWith("vex_guest_pinned_notes_") ||
        key.startsWith("vex_guest_calendar_events_")
    );
  } catch {
    return false;
  }
}

function readSessionJson(key, fallback) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export async function transferGuestDataToAccount(firebaseUser) {
  if (typeof window === "undefined" || !firebaseUser || !db) {
    clearGuestSessionData();
    return { transferred: false, counts: {} };
  }

  // Snapshot all guest data synchronously BEFORE any await so navigation/auth changes cannot lose it
  const guestTeams = readSessionJson("vex_guest_teams", []);
  const guestComps = readSessionJson("vex_guest_competitions", []);
  const guestScripts = readSessionJson("vex_guest_scripts", []);
  const guestMyTeam = sessionStorage.getItem("vex_guest_scouting_my_team");
  const guestTeamMessages = {};
  const guestPinnedNotes = {};
  const guestCalendarEvents = {};

  if (Array.isArray(guestTeams)) {
    for (const team of guestTeams) {
      if (!team?.id) continue;
      guestTeamMessages[team.id] = readSessionJson(`vex_guest_team_messages_${team.id}`, []);
      guestPinnedNotes[team.id] = sessionStorage.getItem(`vex_guest_pinned_notes_${team.id}`) || "";
      guestCalendarEvents[team.id] = readSessionJson(`vex_guest_calendar_events_${team.id}`, []);
    }
  }

  const uid = firebaseUser.uid;
  const displayName = firebaseUser.displayName || "User";
  const photoURL = firebaseUser.photoURL || "";
  const teamIdMap = new Map();
  const counts = { teams: 0, messages: 0, events: 0, competitions: 0, scripts: 0, myTeam: 0 };

  // 1. Migrate guest teams first so competitions, messages, notes, and calendar events can link to them
  if (Array.isArray(guestTeams)) {
    for (const team of guestTeams) {
      try {
        const pinnedNotes = guestPinnedNotes[team.id] || "";
        const { id: oldTeamId, isGuestPreview, ...rest } = team;
        const newTeamData = {
          ...rest,
          members: [uid],
          admins: [uid],
          memberDetails: {
            [uid]: {
              name: displayName,
              photoURL,
            },
          },
          createdBy: uid,
          createdAt: team.createdAt || new Date().toISOString(),
          ...(pinnedNotes ? { pinnedNotes } : {}),
        };
        const docRef = await addDoc(collection(db, "teams"), newTeamData);
        if (oldTeamId) {
          teamIdMap.set(oldTeamId, docRef.id);
        }
        counts.teams += 1;
      } catch (err) {
        console.error("Error migrating guest team:", err);
      }
    }
  }

  // 2. Migrate guest team messages
  for (const [oldTeamId, newTeamId] of teamIdMap.entries()) {
    const messages = guestTeamMessages[oldTeamId];
    if (!Array.isArray(messages)) continue;
    for (const msg of messages) {
      try {
        const { id: _ignored, ...rest } = msg;
        await addDoc(collection(db, "team_messages"), {
          ...rest,
          teamId: newTeamId,
          senderId: uid,
          senderName: displayName,
          createdAt: msg.createdAt || new Date().toISOString(),
        });
        counts.messages += 1;
      } catch (err) {
        console.error("Error migrating guest team message:", err);
      }
    }
  }

  // 3. Migrate guest calendar events
  for (const [oldTeamId, newTeamId] of teamIdMap.entries()) {
    const events = guestCalendarEvents[oldTeamId];
    if (!Array.isArray(events)) continue;
    for (const ev of events) {
      try {
        const { id: _ignored, ...rest } = ev;
        await addDoc(collection(db, "team_calendar_events"), {
          ...rest,
          teamId: newTeamId,
          createdBy: uid,
          createdAt: ev.createdAt || new Date().toISOString(),
        });
        counts.events += 1;
      } catch (err) {
        console.error("Error migrating guest calendar event:", err);
      }
    }
  }

  // 4. Migrate guest competitions
  if (Array.isArray(guestComps)) {
    for (const comp of guestComps) {
      try {
        const compId = String(comp.id || Date.now());
        const mappedTeamId = comp.teamId ? teamIdMap.get(comp.teamId) || null : null;
        const cleanComp = {
          ...comp,
          id: compId,
          name: (comp.name || "").replace(/\s*\(preview\)/gi, "").trim() || "Competition",
          userId: uid,
        };
        if (mappedTeamId) {
          cleanComp.teamId = mappedTeamId;
        } else {
          delete cleanComp.teamId;
        }
        await setDoc(doc(db, "competitions", compId), cleanComp);
        counts.competitions += 1;
      } catch (err) {
        console.error("Error migrating guest competition:", err);
      }
    }
  }

  // 5. Migrate guest simulator scripts
  if (Array.isArray(guestScripts)) {
    for (const script of guestScripts) {
      try {
        const { id: _ignored, isGuestPreview, ...rest } = script;
        await addDoc(collection(db, "scripts"), {
          ...rest,
          userId: uid,
          name: script.name || "Untitled Script",
          code: script.code || "",
          alliance: script.alliance || "red",
          gameMode: script.gameMode || "push_back",
          robotState: script.robotState || null,
          createdAt: serverTimestamp(),
        });
        counts.scripts += 1;
      } catch (err) {
        console.error("Error migrating guest script:", err);
      }
    }
  }

  // 6. Migrate guest "My Team" scouting profile (stored in localStorage for real users)
  try {
    if (guestMyTeam) {
      localStorage.setItem("scouting_my_team", guestMyTeam);
      counts.myTeam = 1;
    }
  } catch (err) {
    console.error("Error migrating guest my team profile:", err);
  }

  clearGuestSessionData();
  return { transferred: true, counts };
}
