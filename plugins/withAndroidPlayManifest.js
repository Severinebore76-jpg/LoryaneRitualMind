const { withAndroidManifest } = require("expo/config-plugins");

module.exports = function withAndroidPlayManifest(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";

    // Preserve the portrait UI without excluding fixed-landscape devices at install time.
    const features = (manifest["uses-feature"] ??= []);
    const portrait = features.find(
      (feature) => feature.$?.["android:name"] === "android.hardware.screen.portrait"
    );
    if (portrait) portrait.$["android:required"] = "false";
    else features.push({ $: {
      "android:name": "android.hardware.screen.portrait",
      "android:required": "false",
    } });

    // The app only plays audio in the foreground and never records audio.
    // expo-audio includes these unused services in its library manifest by default.
    const application = manifest.application?.[0];
    if (!application) throw new Error("Android application manifest is missing");
    const services = (application.service ??= []);
    for (const name of [
      "expo.modules.audio.service.AudioControlsService",
      "expo.modules.audio.service.AudioRecordingService",
    ]) {
      const existing = services.find((service) => service.$?.["android:name"] === name);
      const removal = { $: { "android:name": name, "tools:node": "remove" } };
      if (existing) Object.assign(existing, removal);
      else services.push(removal);
    }
    return mod;
  });
};
