import { StyleSheet, Text, View } from "react-native";

export default function TabOneScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>LevelUpAuto</Text>
      <Text style={styles.text}>
        Diagnostics shows live engine data and fault codes. Open that tab to use demo mode without an
        adapter.
      </Text>
      <Text style={styles.text}>
        Readings stay on this phone. There is no tracking and no account. This app never controls the
        vehicle.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
  },
  text: {
    fontSize: 16,
    textAlign: "center",
    paddingHorizontal: 20,
  },
});
