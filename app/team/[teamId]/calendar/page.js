"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { db, hasFirebaseConfig } from "@/lib/firebase";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

const CREATE_COMPETITION_OPTION = "__create_new_competition__";
const createEmptyTime = () => ({ hours: "", minutes: "", meridiem: "AM" });

const dateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const normalizeDate = (value) => {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateKey(date);
};

const formatDate = (value, options = { weekday: "long", month: "long", day: "numeric", year: "numeric" }) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, options);
};

const getCalendarStorageKey = (teamId) => `vex_guest_calendar_events_${teamId}`;
const normalizeTime = ({ hours, minutes, meridiem }) => {
  if (!hours && !minutes) return "";
  if (!/^(0[1-9]|1[0-2])$/.test(hours) || !/^\d{2}$/.test(minutes) || Number(minutes) > 59) return null;
  return `${hours}:${minutes} ${meridiem}`;
};

const getCalendarErrorMessage = (error, action) => {
  if (!hasFirebaseConfig) {
    return "Firebase is not configured. Check the Firebase web app settings in your environment variables.";
  }
  if (error?.code === "permission-denied") {
    return `Firebase denied calendar ${action}. Firestore rules must allow team members to access the team_calendar_events collection.`;
  }
  return `The team calendar ${action} failed. Please try again.`;
};

function TimeField({ label, value, onChange }) {
  const update = (key, nextValue) => onChange({ ...value, [key]: nextValue });
  const inputClassName = "w-10 border-0 border-b-2 border-slate-600 bg-transparent px-0 py-1 text-center font-mono text-sm text-white outline-none transition-colors focus:border-cyan-300";

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-xs font-mono text-slate-400">{label}</legend>
      <div className="flex items-center gap-1">
        <input
          aria-label={`${label} hour`}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={2}
          placeholder="01"
          value={value.hours}
          onChange={(event) => update("hours", event.target.value.replace(/\D/g, "").slice(0, 2))}
          className={inputClassName}
        />
        <span className="pb-1 font-mono text-slate-400">:</span>
        <input
          aria-label={`${label} minute`}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={2}
          placeholder="00"
          value={value.minutes}
          onChange={(event) => update("minutes", event.target.value.replace(/\D/g, "").slice(0, 2))}
          className={inputClassName}
        />
        <select
          aria-label={`${label} AM or PM`}
          value={value.meridiem}
          onChange={(event) => update("meridiem", event.target.value)}
          className="ml-1 border-0 border-b-2 border-slate-600 bg-transparent px-1 py-1 font-mono text-xs text-white outline-none focus:border-cyan-300"
        >
          <option value="AM" className="bg-slate-900">AM</option>
          <option value="PM" className="bg-slate-900">PM</option>
        </select>
      </div>
    </fieldset>
  );
}

function getMonthDays(month) {
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const firstDayOffset = start.getDay();
  return Array.from({ length: 42 }, (_, index) =>
    new Date(month.getFullYear(), month.getMonth(), index - firstDayOffset + 1)
  );
}

export default function TeamCalendarPage({ params }) {
  const { teamId } = use(params);
  const { user } = useAuth();
  const router = useRouter();
  const [team, setTeam] = useState(null);
  const [events, setEvents] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewMonth, setViewMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()));
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventType, setEventType] = useState("workday");
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState(() => dateKey(new Date()));
  const [eventStartTime, setEventStartTime] = useState(createEmptyTime);
  const [eventEndTime, setEventEndTime] = useState(createEmptyTime);
  const [attendeeIds, setAttendeeIds] = useState([]);
  const [showOtherAttendeeInput, setShowOtherAttendeeInput] = useState(false);
  const [otherAttendeeName, setOtherAttendeeName] = useState("");
  const [otherAttendees, setOtherAttendees] = useState([]);
  const [newCompetitionName, setNewCompetitionName] = useState("");
  const [selectedCompetitionId, setSelectedCompetitionId] = useState("");
  const [taskDrafts, setTaskDrafts] = useState({});
  const [savingEvent, setSavingEvent] = useState(false);

  useEffect(() => {
    if (user === undefined) return;
    if (!user) {
      router.push("/team");
      return;
    }

    let active = true;
    const loadCalendar = async () => {
      setLoading(true);
      setError("");
      try {
        let currentTeam;
        if (user.isGuest) {
          const savedTeams = sessionStorage.getItem("vex_guest_teams");
          const guestTeams = savedTeams ? JSON.parse(savedTeams) : [];
          currentTeam = guestTeams.find((candidate) => candidate.id === teamId);
        } else {
          if (!db) {
            throw new Error("Firebase is not configured");
          }
          const teamSnapshot = await getDoc(doc(db, "teams", teamId));
          if (teamSnapshot.exists()) {
            const data = teamSnapshot.data();
            if ((data.members || []).includes(user.uid)) {
              currentTeam = { id: teamSnapshot.id, ...data };
            }
          }
        }

        if (!currentTeam) {
          router.push("/team");
          return;
        }
        if (!active) return;
        setTeam(currentTeam);

        if (user.isGuest) {
          const savedEvents = sessionStorage.getItem(getCalendarStorageKey(teamId));
          const guestEvents = savedEvents ? JSON.parse(savedEvents) : [];
          const savedCompetitions = sessionStorage.getItem("vex_guest_competitions");
          const guestCompetitions = savedCompetitions ? JSON.parse(savedCompetitions) : [];
          if (active) {
            setEvents(guestEvents);
            setCompetitions(guestCompetitions.filter((competition) => normalizeDate(competition.date)));
          }
        } else {
          const [eventSnapshot, teamCompetitionSnapshot, userCompetitionSnapshot] = await Promise.all([
            getDocs(query(collection(db, "team_calendar_events"), where("teamId", "==", teamId))),
            getDocs(query(collection(db, "competitions"), where("teamId", "==", teamId))),
            getDocs(query(collection(db, "competitions"), where("userId", "==", user.uid))),
          ]);
          if (active) {
            setEvents(eventSnapshot.docs.map((eventDoc) => ({ id: eventDoc.id, ...eventDoc.data() })));
            const availableCompetitions = new Map();
            [...teamCompetitionSnapshot.docs, ...userCompetitionSnapshot.docs].forEach((competitionDoc) => {
              availableCompetitions.set(competitionDoc.id, { id: competitionDoc.id, ...competitionDoc.data() });
            });
            setCompetitions(Array.from(availableCompetitions.values())
              .filter((competition) => normalizeDate(competition.date)));
          }
        }
      } catch (loadError) {
        console.error("Error loading team calendar:", loadError);
        if (active) setError(getCalendarErrorMessage(loadError, "load"));
      } finally {
        if (active) setLoading(false);
      }
    };

    loadCalendar();
    return () => {
      active = false;
    };
  }, [user, teamId, router]);

  const calendarEntries = useMemo(() => {
    const linkedCompetitionIds = new Set(events
      .filter((event) => event.type === "competition")
      .map((event) => event.competitionId));
    return [
    ...events.map((event) => ({ ...event, entryType: event.type || "workday" })),
    ...competitions.filter((competition) => competition.teamId === teamId && !linkedCompetitionIds.has(competition.id)).map((competition) => ({
      id: `competition-${competition.id}`,
      title: competition.name || "Competition",
      date: normalizeDate(competition.date),
      entryType: "competition",
      readOnly: true,
    })),
  ].filter((entry) => entry.date);
  }, [events, competitions, teamId]);

  const monthDays = useMemo(() => getMonthDays(viewMonth), [viewMonth]);
  const selectedCalendarCompetition = competitions.find((competition) => competition.id === selectedCompetitionId);
  const sharedCompetitionCount = competitions.filter((competition) => competition.teamId === teamId).length;
  const selectedEntries = calendarEntries
    .filter((entry) => entry.date === selectedDate)
    .sort((a, b) => (a.startTime || "").localeCompare(b.startTime || ""));

  const updateEventDate = (value) => {
    setEventDate(value);
    if (!value) return;
    setSelectedDate(value);
    setViewMonth(new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, 1));
  };

  const changeMonth = (amount) => {
    const nextMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + amount, 1);
    setViewMonth(nextMonth);
    const nextDate = dateKey(nextMonth);
    setSelectedDate(nextDate);
    setEventDate(nextDate);
  };

  const toggleAttendee = (memberId) => {
    setAttendeeIds((current) => current.includes(memberId)
      ? current.filter((id) => id !== memberId)
      : [...current, memberId]);
  };

  const handleCreateEvent = async (event) => {
    event.preventDefault();
    const isCreatingCompetition = eventType === "competition" && selectedCompetitionId === CREATE_COMPETITION_OPTION;
    const selectedCompetition = eventType === "competition"
      ? competitions.find((competition) => competition.id === selectedCompetitionId)
      : null;
    if (eventType === "competition" && !selectedCompetition && !isCreatingCompetition) {
      setError("Choose a competition to add to the calendar.");
      return;
    }
    if (isCreatingCompetition && (!newCompetitionName.trim() || !eventDate)) {
      setError("Enter a competition name and date.");
      return;
    }
    if (eventType !== "competition" && (!eventTitle.trim() || !eventDate)) return;
    const pendingOtherAttendee = otherAttendeeName.trim();
    const startTime = normalizeTime(eventStartTime);
    const endTime = normalizeTime(eventEndTime);
    if (startTime === null || endTime === null) {
      setError("Enter a valid time using two hour digits (01–12), two minute digits (00–59), and AM or PM.");
      return;
    }
    const newCompetition = isCreatingCompetition
      ? {
          id: Date.now().toString(),
          name: newCompetitionName.trim(),
          date: eventDate,
          gameMode: "push_back",
          teamId,
          teams: [],
          ...(!user.isGuest ? { userId: user.uid } : {}),
        }
      : null;
    const dateToSave = selectedCompetition ? normalizeDate(selectedCompetition.date) : eventDate;
    const competitionId = selectedCompetition?.id || newCompetition?.id;

    setSavingEvent(true);
    setError("");
    const eventData = {
      teamId,
      title: selectedCompetition?.name || newCompetition?.name || eventTitle.trim(),
      type: eventType,
      date: dateToSave,
      startTime,
      endTime,
      attendeeIds,
      otherAttendees: [...otherAttendees, ...(pendingOtherAttendee ? [pendingOtherAttendee] : [])],
      tasks: [],
      createdBy: user.uid,
      createdAt: new Date().toISOString(),
      ...(competitionId ? { competitionId } : {}),
    };

    try {
      if (user.isGuest) {
        if (newCompetition) {
          const updatedCompetitions = [...competitions, newCompetition];
          sessionStorage.setItem("vex_guest_competitions", JSON.stringify(updatedCompetitions));
          setCompetitions(updatedCompetitions);
        }
        const newEvent = { ...eventData, id: `guest-calendar-${Date.now()}` };
        const updatedEvents = [...events, newEvent];
        sessionStorage.setItem(getCalendarStorageKey(teamId), JSON.stringify(updatedEvents));
        setEvents(updatedEvents);
      } else if (newCompetition) {
        const eventRef = doc(collection(db, "team_calendar_events"));
        const batch = writeBatch(db);
        batch.set(doc(db, "competitions", newCompetition.id), newCompetition);
        batch.set(eventRef, eventData);
        await batch.commit();
        setCompetitions((current) => [...current, newCompetition]);
        setEvents((current) => [...current, { ...eventData, id: eventRef.id }]);
      } else {
        const eventRef = await addDoc(collection(db, "team_calendar_events"), eventData);
        setEvents((current) => [...current, { ...eventData, id: eventRef.id }]);
      }
      setSelectedDate(dateToSave);
      setViewMonth(new Date(Number(dateToSave.slice(0, 4)), Number(dateToSave.slice(5, 7)) - 1, 1));
      setEventTitle("");
      setNewCompetitionName("");
      setSelectedCompetitionId("");
      setEventStartTime(createEmptyTime());
      setEventEndTime(createEmptyTime());
      setAttendeeIds([]);
      setShowOtherAttendeeInput(false);
      setOtherAttendeeName("");
      setOtherAttendees([]);
      setShowEventForm(false);
    } catch (saveError) {
      console.error("Error creating calendar event:", saveError);
      setError(getCalendarErrorMessage(saveError, "save"));
    } finally {
      setSavingEvent(false);
    }
  };

  const saveEventChanges = async (eventId, changes) => {
    if (user.isGuest) {
      const updatedEvents = events.map((event) =>
        event.id === eventId ? { ...event, ...changes } : event
      );
      sessionStorage.setItem(getCalendarStorageKey(teamId), JSON.stringify(updatedEvents));
      setEvents(updatedEvents);
      return;
    }
    await updateDoc(doc(db, "team_calendar_events", eventId), changes);
    setEvents((current) => current.map((event) =>
      event.id === eventId ? { ...event, ...changes } : event
    ));
  };

  const handleAddTask = async (event, entry) => {
    event.preventDefault();
    const title = taskDrafts[entry?.id]?.trim();
    if (!entry || !title) return;
    const task = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      completed: false,
      createdBy: user.uid,
    };
    try {
      await saveEventChanges(entry.id, { tasks: [...(entry.tasks || []), task] });
      setTaskDrafts((current) => ({ ...current, [entry.id]: "" }));
      setError("");
    } catch (saveError) {
      console.error("Error adding calendar task:", saveError);
      setError(getCalendarErrorMessage(saveError, "update"));
    }
  };

  const handleToggleTask = async (entry, taskId) => {
    const tasks = (entry.tasks || []).map((task) =>
      task.id === taskId ? { ...task, completed: !task.completed } : task
    );
    try {
      await saveEventChanges(entry.id, { tasks });
      setError("");
    } catch (saveError) {
      console.error("Error updating calendar task:", saveError);
      setError(getCalendarErrorMessage(saveError, "update"));
    }
  };

  const handleDeleteEvent = async (entry) => {
    if (!window.confirm(`Delete "${entry.title}" from the team calendar?`)) return;
    try {
      if (user.isGuest) {
        const updatedEvents = events.filter((event) => event.id !== entry.id);
        sessionStorage.setItem(getCalendarStorageKey(teamId), JSON.stringify(updatedEvents));
        setEvents(updatedEvents);
      } else {
        await deleteDoc(doc(db, "team_calendar_events", entry.id));
        setEvents((current) => current.filter((event) => event.id !== entry.id));
      }
      setError("");
    } catch (deleteError) {
      console.error("Error deleting calendar event:", deleteError);
      setError(getCalendarErrorMessage(deleteError, "delete"));
    }
  };

  if (loading) {
    return <div className="flex min-h-[70vh] items-center justify-center font-mono text-cyan-400">Loading team calendar...</div>;
  }

  if (!team) return null;

  const memberIds = team.members || [];
  const getMemberName = (memberId) => team.memberDetails?.[memberId]?.name || memberId;

  return (
    <main className="mx-auto min-h-[calc(100vh-80px)] w-full max-w-6xl px-4 py-8 text-slate-100 md:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href={`/team/${teamId}`}
            className="mb-4 inline-flex items-center rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-4 py-2 font-mono text-sm font-bold text-cyan-200 transition-colors hover:border-cyan-300/60 hover:bg-cyan-500/20"
          >
            Back to {team.name}
          </Link>
          <h1 className="text-3xl font-black font-mono uppercase tracking-tight text-white md:text-4xl">Team Calendar</h1>
          <p className="mt-2 text-sm text-slate-400">Competitions, work days, due dates, and team to-dos in one shared place.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!showEventForm) setEventDate(selectedDate);
            setShowEventForm((current) => !current);
          }}
          className="rounded-lg bg-cyan-600 px-4 py-2.5 font-mono text-sm font-bold text-white transition-colors hover:bg-cyan-500"
        >
          {showEventForm ? "Cancel" : "+ Add Calendar Event"}
        </button>
      </div>

      {user.isGuest && (
        <p className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Guest calendar changes stay in this browser session and are cleared when you leave guest mode.
        </p>
      )}
      {error && (
        <p role="alert" className="mb-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      {showEventForm && (
        <form onSubmit={handleCreateEvent} className="mb-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl">
          <h2 className="mb-4 font-mono text-lg font-bold text-white">Add to the team calendar</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-xs font-mono text-slate-400">
              Event type
              <select
                value={eventType}
                onChange={(event) => {
                  setEventType(event.target.value);
                  setError("");
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
              >
                <option value="competition">Competition</option>
                <option value="workday">Work day</option>
                <option value="deadline">Due date</option>
              </select>
            </label>
            {eventType === "competition" ? (
              <>
                <label className="space-y-1 text-xs font-mono text-slate-400">
                  Choose competition
                  <select
                    value={selectedCompetitionId}
                    onChange={(event) => {
                      setSelectedCompetitionId(event.target.value);
                      setNewCompetitionName("");
                      setError("");
                    }}
                    required
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                  >
                    <option value="">Select a competition...</option>
                    {competitions.map((competition) => {
                      const alreadyAdded = events.some((calendarEvent) => calendarEvent.competitionId === competition.id);
                      return (
                        <option key={competition.id} value={competition.id} disabled={alreadyAdded}>
                          {competition.name}{alreadyAdded ? " (already on calendar)" : ""}
                        </option>
                      );
                    })}
                    <option value={CREATE_COMPETITION_OPTION}>+ Create a new competition</option>
                  </select>
                </label>
                {selectedCompetitionId === CREATE_COMPETITION_OPTION ? (
                  <>
                    <label className="space-y-1 text-xs font-mono text-slate-400">
                      New competition name
                      <input
                        required
                        maxLength={100}
                        value={newCompetitionName}
                        onChange={(event) => setNewCompetitionName(event.target.value)}
                        placeholder="Competition name"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder:text-slate-600"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-mono text-slate-400">
                      Competition date
                      <input
                        required
                        type="date"
                        value={eventDate}
                        onChange={(event) => updateEventDate(event.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                      />
                    </label>
                    <p className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-xs text-slate-400 md:col-span-2">
                      This will create the competition, share it with this team, and add it to the calendar.
                    </p>
                  </>
                ) : (
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-xs text-slate-400 md:col-span-2">
                    {selectedCalendarCompetition
                      ? `Competition date: ${formatDate(normalizeDate(selectedCalendarCompetition.date))}`
                      : selectedCompetitionId
                        ? "That competition is no longer available. Choose another."
                        : competitions.length
                          ? "Choose one of your competitions or a competition already shared with this team."
                          : "No existing competitions found. Choose “Create a new competition” above to add one."}
                  </div>
                )}
              </>
            ) : (
              <>
                <label className="space-y-1 text-xs font-mono text-slate-400">
                  Name
                  <input
                    required
                    maxLength={100}
                    value={eventTitle}
                    onChange={(event) => setEventTitle(event.target.value)}
                    placeholder={eventType === "workday" ? "Build day, scrimmage prep..." : "Notebook submission, parts order..."}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder:text-slate-600"
                  />
                </label>
                <label className="space-y-1 text-xs font-mono text-slate-400">
                  Date
                  <input
                    required
                    type="date"
                    value={eventDate}
                    onChange={(event) => updateEventDate(event.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                  />
                </label>
              </>
            )}
            <div className="grid grid-cols-2 gap-3">
              <TimeField label="Start time" value={eventStartTime} onChange={setEventStartTime} />
              <TimeField label="End time" value={eventEndTime} onChange={setEventEndTime} />
            </div>
          </div>
          <fieldset className="mt-5">
            <legend className="mb-2 text-xs font-mono text-slate-400">Who needs to come?</legend>
            <div className="flex flex-wrap gap-2">
              {memberIds.map((memberId) => (
                <label key={memberId} className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-mono transition-colors ${
                  attendeeIds.includes(memberId)
                    ? "border-cyan-400/60 bg-cyan-500/15 text-cyan-200"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500"
                }`}>
                  <input
                    type="checkbox"
                    checked={attendeeIds.includes(memberId)}
                    onChange={() => toggleAttendee(memberId)}
                    className="sr-only"
                  />
                  {getMemberName(memberId)}
                </label>
              ))}
              <button
                type="button"
                onClick={() => setShowOtherAttendeeInput(true)}
                className="rounded-full border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-mono text-slate-400 transition-colors hover:border-slate-500"
              >
                + Other
              </button>
            </div>
            {otherAttendees.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {otherAttendees.map((name, index) => (
                  <li key={`${name}-${index}`} className="flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 py-1 pl-3 pr-1 text-xs text-cyan-100">
                    {name}
                    <button
                      type="button"
                      aria-label={`Remove ${name}`}
                      onClick={() => setOtherAttendees((current) => current.filter((_, attendeeIndex) => attendeeIndex !== index))}
                      className="grid h-5 w-5 place-items-center rounded-full text-cyan-200 hover:bg-red-500/20 hover:text-red-200"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {showOtherAttendeeInput && (
              <div className="mt-3 max-w-sm">
                <label htmlFor="other-attendee-name" className="mb-1 block text-xs font-mono text-slate-400">Other attendee name</label>
                <div className="flex gap-2">
                  <input
                    id="other-attendee-name"
                    maxLength={80}
                    value={otherAttendeeName}
                    onChange={(event) => setOtherAttendeeName(event.target.value)}
                    placeholder="Enter their name"
                    className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder:text-slate-600"
                  />
                  <button
                    type="button"
                    aria-label="Add attendee"
                    title="Add attendee"
                    disabled={!otherAttendeeName.trim()}
                    onClick={() => {
                      const name = otherAttendeeName.trim();
                      if (!name) return;
                      setOtherAttendees((current) => [...current, name]);
                      setOtherAttendeeName("");
                      setShowOtherAttendeeInput(false);
                    }}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-cyan-400/40 bg-cyan-500/10 text-lg font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ✓
                  </button>
                </div>
              </div>
            )}
          </fieldset>
          <button
            type="submit"
            disabled={savingEvent}
            className="mt-5 rounded-lg bg-cyan-600 px-5 py-2.5 font-mono text-sm font-bold text-white hover:bg-cyan-500 disabled:opacity-50"
          >
            {savingEvent ? "Saving..." : "Save event"}
          </button>
        </form>
      )}

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <div className="rounded-3xl bg-gradient-to-br from-blue-500/65 via-slate-500/70 to-red-500/65 p-[2px]">
          <div className="rounded-[22px] border border-blue-100/10 bg-[#0b1222] p-4 shadow-[inset_0_0_24px_rgba(59,130,246,0.07),inset_0_0_18px_rgba(239,68,68,0.05)] md:p-6">
            <div className="mb-5 flex items-center justify-between">
              <span className="text-[9px] font-mono font-bold uppercase tracking-[0.22em] text-slate-500">Month view</span>
              <button
                type="button"
                onClick={() => {
                  const today = new Date();
                  setViewMonth(today);
                  setSelectedDate(dateKey(today));
                  setEventDate(dateKey(today));
                }}
                className="rounded-full border border-slate-700/80 px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-200 transition-colors hover:border-cyan-300/50 hover:bg-cyan-300/10"
              >
                Today
              </button>
            </div>
            <div className="relative mb-6 flex items-center justify-center">
              <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month" className="absolute left-0 grid h-9 w-9 place-items-center rounded-full border border-slate-700 bg-slate-900/70 text-slate-300 transition hover:border-cyan-300/50 hover:text-cyan-200">‹</button>
              <h2 className="text-center text-base font-semibold tracking-wide text-slate-100 md:text-lg">
                {viewMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
              </h2>
              <button type="button" onClick={() => changeMonth(1)} aria-label="Next month" className="absolute right-0 grid h-9 w-9 place-items-center rounded-full border border-slate-700 bg-slate-900/70 text-slate-300 transition hover:border-cyan-300/50 hover:text-cyan-200">›</button>
            </div>
            <div className="grid grid-cols-7 gap-x-1 gap-y-2 text-center sm:gap-x-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className="py-2 text-[9px] font-mono font-bold uppercase tracking-[0.16em] text-slate-500 sm:text-[10px]">{day}</div>
            ))}
            {monthDays.map((day) => {
              const key = dateKey(day);
              const dayEntries = calendarEntries.filter((entry) => entry.date === key);
              const inCurrentMonth = day.getMonth() === viewMonth.getMonth();
              const isSelected = selectedDate === key;
              const isToday = dateKey(new Date()) === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSelectedDate(key);
                    if (showEventForm) setEventDate(key);
                  }}
                  aria-pressed={selectedDate === key}
                  className={`group relative flex aspect-square min-h-10 items-center justify-center rounded-full border border-transparent transition-colors ${
                    inCurrentMonth
                      ? "hover:bg-slate-900/80"
                      : "opacity-40 hover:bg-slate-900/50"
                  }`}
                >
                  <span className={`grid h-8 w-8 place-items-center rounded-full text-xs font-mono transition-colors sm:h-9 sm:w-9 ${
                    isSelected
                      ? "border-2 border-cyan-100/60 bg-gradient-to-br from-cyan-300 to-cyan-400 font-bold text-slate-950"
                      : isToday
                        ? "border border-cyan-400/50 text-cyan-200"
                        : inCurrentMonth
                          ? "text-slate-300 group-hover:text-white"
                          : "text-slate-600"
                  }`}>
                    {day.getDate()}
                  </span>
                  {dayEntries.length > 0 && (
                    <span className="absolute bottom-1 flex gap-1">
                      {dayEntries.slice(0, 3).map((entry) => (
                        <span
                          key={entry.id}
                          className={`h-1.5 w-1.5 rounded-full ${
                            entry.entryType === "competition" ? "bg-blue-400" : entry.entryType === "deadline" ? "bg-amber-400" : "bg-cyan-400"
                          }`}
                        />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
            </div>
            <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-800/80 pt-4 text-[10px] font-mono text-slate-400">
              <span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-blue-400" />Competition</span>
              <span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-cyan-400" />Work day</span>
              <span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-amber-400" />Due date</span>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400">Daily agenda</p>
              <h2 className="mt-1 text-lg font-bold font-mono text-white">{formatDate(selectedDate)}</h2>
            </div>
            <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-mono text-slate-400">
              {selectedEntries.length} {selectedEntries.length === 1 ? "event" : "events"}
            </span>
          </div>
          {selectedEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/30 p-6 text-center">
              <p className="font-mono text-sm text-slate-400">Nothing scheduled for this day.</p>
              <button type="button" onClick={() => { setEventDate(selectedDate); setShowEventForm(true); }} className="mt-3 text-xs font-mono font-bold text-cyan-400 hover:text-cyan-300">
                Add an event →
              </button>
            </div>
          ) : selectedEntries.map((entry) => {
            const typeStyle = entry.entryType === "competition"
              ? "border-blue-500/40 bg-blue-500/10 text-blue-200"
              : entry.entryType === "deadline"
                ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                : "border-cyan-500/40 bg-cyan-500/10 text-cyan-200";
            return (
              <article key={entry.id} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 shadow-lg">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wide ${typeStyle}`}>
                      {entry.entryType === "competition" ? "Competition" : entry.entryType === "deadline" ? "Due date" : "Work day"}
                    </span>
                    <h3 className="mt-2 font-bold text-white">{entry.title}</h3>
                    {(entry.startTime || entry.endTime) && (
                      <p className="mt-1 text-xs font-mono text-slate-400">{entry.startTime || "—"}{entry.endTime ? `–${entry.endTime}` : ""}</p>
                    )}
                  </div>
                  {!entry.readOnly && (
                    <button type="button" onClick={() => handleDeleteEvent(entry)} className="rounded p-1 text-slate-500 hover:bg-red-500/10 hover:text-red-300" aria-label={`Delete ${entry.title}`}>
                      ✕
                    </button>
                  )}
                </div>
                {(entry.attendeeIds?.length > 0 || entry.otherAttendees?.length > 0) && (
                  <p className="mt-3 text-xs text-slate-400">
                    <span className="font-mono text-slate-500">Attending:</span>{" "}
                    {[...(entry.attendeeIds || []).map(getMemberName), ...(entry.otherAttendees || [])].join(", ")}
                  </p>
                )}
                {!entry.readOnly && (
                  <div className="mt-4 border-t border-slate-800 pt-3">
                    <p className="mb-2 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">Tasks</p>
                    <div className="space-y-2">
                      {(entry.tasks || []).map((task) => (
                        <label key={task.id} className="flex cursor-pointer items-start gap-2 text-sm text-slate-300">
                          <input
                            type="checkbox"
                            checked={Boolean(task.completed)}
                            onChange={() => handleToggleTask(entry, task.id)}
                            className="mt-0.5 accent-cyan-500"
                          />
                          <span className={task.completed ? "text-slate-500 line-through" : ""}>{task.title}</span>
                        </label>
                      ))}
                    </div>
                    <form onSubmit={(event) => handleAddTask(event, entry)} className="mt-3 flex gap-2">
                      <input
                        value={taskDrafts[entry.id] || ""}
                        onChange={(event) => setTaskDrafts((current) => ({ ...current, [entry.id]: event.target.value }))}
                        placeholder="Add a task..."
                        maxLength={120}
                        className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-600"
                      />
                      <button type="submit" className="rounded-lg border border-cyan-500/40 px-3 py-2 text-xs font-mono font-bold text-cyan-300 hover:bg-cyan-500/10">
                        Add
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
          <p className="text-[11px] leading-relaxed text-slate-500">
            {sharedCompetitionCount
              ? `${sharedCompetitionCount} competition${sharedCompetitionCount === 1 ? "" : "s"} shared with this team sync from Scouting.`
              : "Share a competition with this team from Scouting to see its date here."}
          </p>
        </div>
      </section>
    </main>
  );
}
