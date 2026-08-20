import React from "react";
import { ScheduleView } from "./ScheduleView";

export function ReservationStatus({ events = [], setEvents = () => {}, votes = {}, onDeleteEvent }) {
  return <ScheduleView events={events} setEvents={setEvents} votes={votes} onDeleteEvent={onDeleteEvent} />;
}
