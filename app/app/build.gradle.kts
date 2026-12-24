plugins {
    id("com.android.application")
}

android {
    namespace = "dev.bookreader"
    compileSdk = 34

    defaultConfig {
        applicationId = "dev.bookreader"
        // A Trusted Web Activity needs Chrome's trusted-web-activity support, which lands at 26
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        // signed with the debug key so a release build installs by sideload without a keystore
        // ceremony; public/.well-known/assetlinks.json carries that key's fingerprint
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // the whole of the app: the launcher activity, the fallback and the verification live in here,
    // so there is no source of our own to keep in step with the web app
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.5.0")
}

// four folders deep under build/ is not somewhere to go looking for it, so the apk lands at the repo root too
val copyReleaseApk = tasks.register("copyReleaseApk") {
    val built = layout.buildDirectory.file("outputs/apk/release/app-release.apk")
    val target = rootDir.parentFile.resolve("book-reader.apk")
    inputs.file(built)
    outputs.file(target)
    doLast {
        built.get().asFile.copyTo(target, overwrite = true)
    }
}

afterEvaluate {
    tasks.named("assembleRelease") {
        finalizedBy(copyReleaseApk)
    }
}
