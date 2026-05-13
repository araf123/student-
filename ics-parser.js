/**
 * ICS (iCalendar) file parser for Google Calendar exports.
 * Extracts student name from X-WR-CALNAME and events from VEVENT blocks.
 */

function parseICS(icsContent) {
  const lines = icsContent.replace(/\r\n /g, '').split(/\r?\n/);
  
  let calendarName = '';
  let timezone = 'UTC';
  const events = [];
  let currentEvent = null;

  for (const line of lines) {
    const [key, ...valueParts] = line.split(':');
    const value = valueParts.join(':').trim();

    if (key === 'X-WR-CALNAME') {
      calendarName = value.trim();
    } else if (key === 'X-WR-TIMEZONE') {
      timezone = value.trim();
    } else if (line === 'BEGIN:VEVENT') {
      currentEvent = {};
    } else if (line === 'END:VEVENT' && currentEvent) {
      events.push(currentEvent);
      currentEvent = null;
    } else if (currentEvent) {
      switch (key) {
        case 'SUMMARY':
          currentEvent.summary = value.replace(/\\\,/g, ',').replace(/\\\;/g, ';').trim();
          break;
        case 'DTSTART':
        case 'DTSTART;VALUE=DATE':
          currentEvent.startDate = parseICSDate(value);
          break;
        case 'DTEND':
        case 'DTEND;VALUE=DATE':
          currentEvent.endDate = parseICSDate(value);
          break;
        case 'DESCRIPTION':
          currentEvent.description = value.replace(/\\n/g, '\n').replace(/\\\,/g, ',').trim();
          break;
        case 'UID':
          currentEvent.uid = value;
          break;
      }
    }
  }

  // Derive student name from calendar name
  // e.g., "Ahnaf HSC (p)" -> "Ahnaf HSC" with subject "Physics"
  let studentName = calendarName || 'Unknown Student';
  let defaultSubject = null;
  const nameLower = studentName.toLowerCase();
  
  if (nameLower.includes('(p)')) defaultSubject = 'Physics';
  else if (nameLower.includes('(c)')) defaultSubject = 'Chemistry';
  else if (nameLower.includes('(m)')) defaultSubject = 'Math';
  else if (nameLower.includes('(b)')) defaultSubject = 'Biology';

  // Remove the tag from the student name
  studentName = studentName.replace(/\s*\([pcmbPCMB]\)\s*/g, '').trim();

  // Classify events
  const routineItems = [];
  const sessionEvents = [];

  for (const event of events) {
    if (!event.summary) continue;

    const summaryLower = event.summary.toLowerCase();
    const isSession = summaryLower.includes('class') || summaryLower.includes('session');
    
    routineItems.push({
      title: event.summary,
      startDatetime: event.startDate,
      endDatetime: event.endDate,
      notes: event.description || '',
      isSession: isSession,
      sessionType: isSession ? 'scheduled' : null
    });

    if (isSession) {
      sessionEvents.push(event);
    }
  }

  // Sort by start date
  routineItems.sort((a, b) => new Date(a.startDatetime) - new Date(b.startDatetime));

  // Calculate next session date = date of the last non-session task
  const nonSessionItems = routineItems.filter(item => !item.isSession);
  let nextSessionDate = null;
  if (nonSessionItems.length > 0) {
    const lastTask = nonSessionItems[nonSessionItems.length - 1];
    nextSessionDate = lastTask.endDatetime ? lastTask.endDatetime.split('T')[0] : lastTask.startDatetime.split('T')[0];
  }

  // Calculate routine date range
  let startDate = null;
  let endDate = null;
  if (routineItems.length > 0) {
    startDate = routineItems[0].startDatetime.split('T')[0];
    endDate = routineItems[routineItems.length - 1].endDatetime
      ? routineItems[routineItems.length - 1].endDatetime.split('T')[0]
      : routineItems[routineItems.length - 1].startDatetime.split('T')[0];
  }

  return {
    studentName,
    timezone,
    routineItems,
    nextSessionDate,
    startDate,
    endDate,
    eventCount: events.length,
    defaultSubject
  };
}

function parseICSDate(dateStr) {
  // ICS date format: 20260509T100000Z or 20260509
  if (!dateStr) return null;

  const clean = dateStr.replace('Z', '');

  if (clean.length === 8) {
    // Date only: YYYYMMDD
    const year = clean.substring(0, 4);
    const month = clean.substring(4, 6);
    const day = clean.substring(6, 8);
    return `${year}-${month}-${day}`;
  }

  if (clean.length >= 15) {
    // Date + time: YYYYMMDDTHHMMSS
    const year = clean.substring(0, 4);
    const month = clean.substring(4, 6);
    const day = clean.substring(6, 8);
    const hour = clean.substring(9, 11);
    const minute = clean.substring(11, 13);
    const second = clean.substring(13, 15);
    return `${year}-${month}-${day}T${hour}:${minute}:${second}`;
  }

  return dateStr;
}

module.exports = { parseICS };
