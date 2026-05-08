export function getDayName(dateText) {
  const date = new Date(`${dateText}T00:00:00`);
  const days = ["일", "월", "화", "수", "목", "금", "토"];
  return Number.isNaN(date.getTime()) ? "" : days[date.getDay()];
}

export function getTitleByDate(dateText) {
  const date = new Date(`${dateText}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${getDayName(dateText)}요민턴`;
}

export function calcCapacity(courtCount, lesson) {
  return courtCount * 8 - (lesson ? 4 : 0);
}
