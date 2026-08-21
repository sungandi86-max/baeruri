import React from "react";
import { ScheduleView } from "./ScheduleView";

export function ReservationStatus({ events = [], setEvents = () => {}, votes = {}, onDeleteEvent }) {
  const createEvent = async (event) => {
    const created = { ...event, id: Date.now() };
    setEvents((current) => [created, ...current]);
    return created;
  };
  const updateEvent = async (eventId, event) => {
    setEvents((current) => current.map((item) => String(item.id) === String(eventId) ? { ...item, ...event } : item));
    return event;
  };
  const deleteEvent = async (eventId) => {
    if (onDeleteEvent) onDeleteEvent(eventId);
    else setEvents((current) => current.filter((item) => String(item.id) !== String(eventId)));
    return eventId;
  };
  return <ScheduleView events={events} votes={votes} onCreateEvent={createEvent} onUpdateEvent={updateEvent} onDeleteEvent={deleteEvent} />;
}
