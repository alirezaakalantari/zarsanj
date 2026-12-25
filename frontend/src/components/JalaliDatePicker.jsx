import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  formatISODate,
  gregorianToJalali,
  isoToJalaliDisplay,
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAY_SHORT,
  jalaliMonthLength,
  jalaliToGregorian,
  jalaliWeekdayIndex,
  parseISODate,
  todayTehranDateParts,
  todayTehranISO,
} from '../services/jalali';

/**
 * Lightweight, zero-dependency Jalali date picker.
 * Accepts and emits inclusive Gregorian YYYY-MM-DD (Tehran time) for the Go API.
 */
export function JalaliDatePicker({
  id,
  value = '',
  onChange,
  placeholder = 'انتخاب تاریخ',
  disabled = false,
  clearable = true,
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  const todayParts = useMemo(() => todayTehranDateParts(), []);
  const todayJalali = useMemo(
    () => gregorianToJalali(todayParts.gy, todayParts.gm, todayParts.gd),
    [todayParts.gy, todayParts.gm, todayParts.gd]
  );

  const selectedJalali = useMemo(() => {
    const parsed = parseISODate(value);
    if (!parsed) return null;
    return gregorianToJalali(parsed.gy, parsed.gm, parsed.gd);
  }, [value]);

  const [viewYear, setViewYear] = useState(selectedJalali?.jy || todayJalali.jy);
  const [viewMonth, setViewMonth] = useState(selectedJalali?.jm || todayJalali.jm);

  const toggleOpen = () => {
    if (!open) {
      const target = selectedJalali || todayJalali;
      setViewYear(target.jy);
      setViewMonth(target.jm);
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const daysGrid = useMemo(() => {
    const leadingBlanks = jalaliWeekdayIndex(viewYear, viewMonth, 1);
    const totalDays = jalaliMonthLength(viewYear, viewMonth);
    const cells = [];
    for (let i = 0; i < leadingBlanks; i += 1) cells.push(null);
    for (let d = 1; d <= totalDays; d += 1) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectDay = (day) => {
    const { gy, gm, gd } = jalaliToGregorian(viewYear, viewMonth, day);
    onChange?.(formatISODate(gy, gm, gd));
    setOpen(false);
  };

  const handleSelectToday = () => {
    onChange?.(todayTehranISO());
    setOpen(false);
  };

  const displayJalali = value ? isoToJalaliDisplay(value) : '';

  return (
    <div className="date-picker" ref={rootRef}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        className="date-picker-trigger"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={value ? `میلادی: ${value}` : placeholder}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Calendar size={15} className="text-muted" aria-hidden="true" />
          {displayJalali ? (
            <span className="num fw-500">{displayJalali}</span>
          ) : (
            <span className="date-picker-placeholder">{placeholder}</span>
          )}
        </span>
        {clearable && value ? (
          <span
            role="button"
            tabIndex={0}
            aria-label="پاک کردن تاریخ"
            className="text-muted"
            style={{ display: 'inline-flex', padding: 2 }}
            onClick={(e) => {
              e.stopPropagation();
              onChange?.('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                onChange?.('');
              }
            }}
          >
            <X size={14} />
          </span>
        ) : null}
      </button>

      {open && (
        <div className="date-picker-popover" role="dialog" aria-label="تقویم شمسی">
          <div className="calendar-header">
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="ماه قبل"
              onClick={prevMonth}
            >
              <ChevronRight size={16} />
            </button>
            <span className="calendar-title">
              {JALALI_MONTH_NAMES[viewMonth - 1]} <span className="num">{viewYear}</span>
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="ماه بعد"
              onClick={nextMonth}
            >
              <ChevronLeft size={16} />
            </button>
          </div>

          <div className="calendar-weekdays">
            {JALALI_WEEKDAY_SHORT.map((label) => (
              <span key={label} className="calendar-weekday">
                {label}
              </span>
            ))}
          </div>

          <div className="calendar-days">
            {daysGrid.map((day, idx) => {
              if (day === null) return <span key={`blank-${idx}`} />;
              const isToday =
                viewYear === todayJalali.jy &&
                viewMonth === todayJalali.jm &&
                day === todayJalali.jd;
              const isSelected =
                selectedJalali &&
                viewYear === selectedJalali.jy &&
                viewMonth === selectedJalali.jm &&
                day === selectedJalali.jd;
              return (
                <button
                  key={day}
                  type="button"
                  className={`calendar-day${isToday ? ' today' : ''}${isSelected ? ' selected' : ''}`}
                  onClick={() => selectDay(day)}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="calendar-footer">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleSelectToday}
            >
              امروز
            </button>
            {value ? (
              <span className="text-xs text-muted num">{value}</span>
            ) : (
              <span className="text-xs text-muted">تهران</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
