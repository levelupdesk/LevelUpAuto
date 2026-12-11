import { StyleSheet, Text, View } from "react-native";

import {
  formatCoolant,
  formatFuel,
  formatRpm,
  formatSpeed,
  formatVoltage,
} from "@/modules/diagnostics/units";
import type { VehicleSample } from "@/modules/diagnostics/types";

const READINGS: { label: string; value: (sample: VehicleSample) => string }[] = [
  { label: "Speed", value: (sample) => formatSpeed(sample.speedKph) },
  { label: "RPM", value: (sample) => formatRpm(sample.rpm) },
  { label: "Coolant", value: (sample) => formatCoolant(sample.coolantTempC) },
  { label: "Battery", value: (sample) => formatVoltage(sample.batteryVoltageV) },
  { label: "Fuel", value: (sample) => formatFuel(sample.fuelLevelPercent) },
];

export function ReadingGrid({ sample, large }: { sample: VehicleSample; large?: boolean }) {
  return (
    <View style={styles.grid}>
      {READINGS.map((reading) => (
        <View key={reading.label} style={styles.cell}>
          <Text style={styles.label}>{reading.label}</Text>
          <Text style={[styles.value, large ? styles.valueLarge : null]}>{reading.value(sample)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  cell: {
    width: "47%",
    backgroundColor: "#F4F7F5",
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 14,
  },
  label: {
    fontSize: 13,
    color: "#5C6B64",
    marginBottom: 4,
  },
  value: {
    fontSize: 22,
    fontWeight: "600",
    color: "#12211B",
  },
  valueLarge: {
    fontSize: 32,
  },
});
