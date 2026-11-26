import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useApp } from "../context/AppContext";
import { formatDayLabel, toLocalDateKey } from "../lib/format";
import { radius, space } from "../theme";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parseKey(key: string): Date {
  const d = new Date(`${key}T12:00:00`);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function addDays(key: string, days: number): string {
  const d = parseKey(key);
  d.setDate(d.getDate() + days);
  return toLocalDateKey(d);
}

function monthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}

function buildMonthCells(year: number, monthIndex: number) {
  const first = new Date(year, monthIndex, 1, 12);
  const startPad = first.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: ({ key: string; day: number } | null)[] = [];
  for (let i = 0; i < startPad; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) {
    const key = toLocalDateKey(new Date(year, monthIndex, day, 12));
    cells.push({ key, day });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function BookingDatePicker({
  value,
  onChange,
  minKey,
  maxKey,
}: {
  value: string;
  onChange: (next: string) => void;
  minKey: string;
  maxKey: string;
}) {
  const { theme } = useApp();
  const selected = parseKey(value || minKey);
  const [cursor, setCursor] = useState({
    year: selected.getFullYear(),
    month: selected.getMonth(),
  });

  const cells = useMemo(
    () => buildMonthCells(cursor.year, cursor.month),
    [cursor.month, cursor.year]
  );

  const pretty = value
    ? `${formatDayLabel(value)} · ${parseKey(value).toLocaleDateString(undefined, {
        day: "numeric",
        month: "long",
        year: "numeric",
      })}`
    : "Tap a day on the calendar";

  function shiftMonth(delta: number) {
    const d = new Date(cursor.year, cursor.month + delta, 1, 12);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  }

  function pick(key: string) {
    if (key < minKey || key > maxKey) return;
    onChange(key);
  }

  return (
    <View
      style={{
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.card,
        padding: space.md,
        gap: 12,
      }}
    >
      <View
        style={{
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: theme.primary,
          backgroundColor: theme.bg,
          paddingHorizontal: 12,
          paddingVertical: 10,
        }}
      >
        <Text style={{ fontSize: 12, fontWeight: "700", color: theme.muted }}>
          Appointment date
        </Text>
        <Text style={{ fontSize: 16, fontWeight: "800", color: theme.text, marginTop: 2 }}>
          {pretty}
        </Text>
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Pressable
          onPress={() => shiftMonth(-1)}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: radius.md,
            backgroundColor: theme.bg,
          }}
        >
          <Text style={{ fontWeight: "800", color: theme.primary }}>‹</Text>
        </Pressable>
        <Text style={{ fontWeight: "800", color: theme.text }}>
          {monthLabel(cursor.year, cursor.month)}
        </Text>
        <Pressable
          onPress={() => shiftMonth(1)}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: radius.md,
            backgroundColor: theme.bg,
          }}
        >
          <Text style={{ fontWeight: "800", color: theme.primary }}>›</Text>
        </Pressable>
      </View>

      <View style={{ flexDirection: "row" }}>
        {WEEKDAYS.map((w) => (
          <Text
            key={w}
            style={{
              flex: 1,
              textAlign: "center",
              fontSize: 11,
              fontWeight: "700",
              color: theme.muted,
              marginBottom: 6,
            }}
          >
            {w}
          </Text>
        ))}
      </View>

      {Array.from({ length: cells.length / 7 }, (_, week) => (
        <View key={`w-${week}`} style={{ flexDirection: "row" }}>
          {cells.slice(week * 7, week * 7 + 7).map((cell, idx) => {
            if (!cell) {
              return <View key={`e-${week}-${idx}`} style={{ flex: 1, height: 40 }} />;
            }
            const disabled = cell.key < minKey || cell.key > maxKey;
            const active = cell.key === value;
            return (
              <Pressable
                key={cell.key}
                disabled={disabled}
                onPress={() => pick(cell.key)}
                style={{
                  flex: 1,
                  height: 40,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: active ? theme.primary : "transparent",
                    opacity: disabled ? 0.28 : 1,
                  }}
                >
                  <Text
                    style={{
                      fontWeight: active ? "800" : "600",
                      color: active ? "#fff" : theme.text,
                      fontSize: 14,
                    }}
                  >
                    {cell.day}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}

      <Text style={{ fontSize: 12, color: theme.muted }}>
        Pick a day for your stylist, then choose a time below.
      </Text>
    </View>
  );
}

export function bookingDateBounds(daysAhead = 30) {
  const minKey = addDays(toLocalDateKey(new Date()), 0);
  // Allow today; if salon prefers tomorrow-first, caller can override.
  const maxKey = addDays(minKey, daysAhead);
  return { minKey, maxKey };
}
