plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

fun quoted(name: String): String = "\"" + (providers.gradleProperty(name).orNull ?: "") + "\""

android {
    namespace = "org.vellam.android"
    compileSdk = 36

    defaultConfig {
        applicationId = "org.vellam.android"
        // Android 8.0: covers well over 95% of phones in use in India, and gives the
        // background-work and notification-channel APIs the SOS queue relies on.
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "API_URL", quoted("vellam.apiUrl"))
        buildConfigField("String", "SMS_NUMBER", quoted("vellam.smsNumber"))
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.material3)
    implementation(libs.compose.ui)
    implementation(libs.compose.ui.tooling.preview)
    debugImplementation(libs.compose.ui.tooling)
    implementation(libs.activity.compose)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.lifecycle.runtime.compose)
    implementation(libs.work.runtime)
    implementation(libs.serialization.json)
    implementation(libs.coroutines.android)
    implementation(libs.maplibre)
    implementation(libs.play.location)
    testImplementation(libs.junit)
}
