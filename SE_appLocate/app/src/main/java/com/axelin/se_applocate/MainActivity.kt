package com.axelin.se_applocate

import android.Manifest
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.os.Bundle
import android.widget.*
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import com.google.android.gms.location.*
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException
import kotlin.concurrent.thread
import kotlin.math.sqrt

class MainActivity : AppCompatActivity(), SensorEventListener {

    private lateinit var fusedLocationClient: FusedLocationProviderClient
    private lateinit var locationCallback: LocationCallback
    private lateinit var sensorManager: SensorManager
    private var accelValues = FloatArray(3)

    private val serverUrl = "http://18.221.243.120/update.php"

    private var lastLocation: Location? = null
    private var lastSpeed: Float = 0f
    private var isTracking = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val scrollView = ScrollView(this)
        val mainLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(16, 16, 16, 16)
        }

        // Header
        val titleText = TextView(this).apply {
            text = "🗺️ Sistema de Ubicación GPS"
            textSize = 20f
            setTypeface(null, android.graphics.Typeface.BOLD)
            gravity = android.view.Gravity.CENTER
            setPadding(0, 0, 0, 20)
        }

        // Input de usuario
        val userInputLayout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val userLabel = TextView(this).apply { text = "👤 Identificación de Usuario:" }
        val input = EditText(this).apply {
            hint = "Escribe tu nombre o ID"
            setPadding(12, 12, 12, 12)
            background = resources.getDrawable(android.R.drawable.editbox_background)
        }

        // Status display
        val statusText = TextView(this).apply {
            text = "📍 Estado: Detenido"
            textSize = 14f
            setPadding(0, 10, 0, 10)
        }

        // Información de ubicación
        val locationInfo = TextView(this).apply {
            text = "📊 Esperando datos de ubicación..."
            textSize = 12f
            setPadding(0, 5, 0, 15)
        }

        // Botones principales
        val btnStart = Button(this).apply {
            text = "🚀 Iniciar Rastreo GPS"
            setPadding(20, 15, 20, 15)
        }
        val btnStop = Button(this).apply {
            text = "⏹️ Detener Rastreo"
            setPadding(20, 15, 20, 15)
        }
        val btnDelete = Button(this).apply {
            text = "🗑️ Eliminar Usuario"
            setPadding(20, 15, 20, 15)
        }

        // Botón para abrir página web
        val btnOpenWeb = Button(this).apply {
            text = "🌐 Abrir Mapa Web"
            setPadding(20, 15, 20, 15)
        }

        // Información adicional
        val infoText = TextView(this).apply {
            text = """
                ℹ️ Información:
                • Frecuencia de actualización: 5 segundos
                • Precisión: Alta (GPS + Red)
                • Datos enviados: Coordenadas, velocidad, aceleración
                • Servidor: AWS EC2
            """.trimIndent()
            textSize = 11f
            setPadding(0, 20, 0, 0)
            setTextColor(android.graphics.Color.GRAY)
        }

        // Agregar views al layout
        userInputLayout.addView(userLabel)
        userInputLayout.addView(input)

        mainLayout.addView(titleText)
        mainLayout.addView(userInputLayout)
        mainLayout.addView(statusText)
        mainLayout.addView(locationInfo)
        mainLayout.addView(btnStart)
        mainLayout.addView(btnStop)
        mainLayout.addView(btnDelete)
        mainLayout.addView(btnOpenWeb)
        mainLayout.addView(infoText)

        scrollView.addView(mainLayout)
        setContentView(scrollView)

        // Inicializar servicios
        fusedLocationClient = LocationServices.getFusedLocationProviderClient(this)
        sensorManager = getSystemService(SENSOR_SERVICE) as SensorManager
        sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.also { sensor ->
            sensorManager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL)
        }

        var request: LocationRequest? = null

        // Iniciar envío
        btnStart.setOnClickListener {
            val userId = input.text.toString().trim()
            if (userId.isEmpty()) {
                Toast.makeText(this,"⚠️ Por favor escribe tu nombre o ID",Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }

            if (ActivityCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.ACCESS_FINE_LOCATION), 1)
                return@setOnClickListener
            }

            request = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 5000).build()

            locationCallback = object : LocationCallback() {
                override fun onLocationResult(result: LocationResult) {
                    for (loc in result.locations) {
                        sendLocation(loc, userId)
                        updateLocationInfo(locationInfo, loc)
                    }
                }
            }

            fusedLocationClient.requestLocationUpdates(request!!, locationCallback, mainLooper)
            isTracking = true
            statusText.text = "📍 Estado: Rastreando (${userId})"
            Toast.makeText(this,"✅ Rastreo GPS iniciado para $userId",Toast.LENGTH_SHORT).show()
        }

        // Detener envío
        btnStop.setOnClickListener {
            if (::locationCallback.isInitialized && request != null) {
                fusedLocationClient.removeLocationUpdates(locationCallback)
                isTracking = false
                statusText.text = "📍 Estado: Detenido"
                locationInfo.text = "📊 Rastreo detenido"
                Toast.makeText(this,"⏹️ Rastreo GPS detenido",Toast.LENGTH_SHORT).show()
            }
        }

        // Eliminar usuario
        btnDelete.setOnClickListener {
            val userId = input.text.toString().trim()
            if (userId.isEmpty()) {
                Toast.makeText(this,"⚠️ Por favor escribe tu nombre o ID",Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            deleteUser(userId)
            Toast.makeText(this,"🗑️ Usuario $userId eliminado del servidor",Toast.LENGTH_SHORT).show()
        }

        // Abrir página web
        btnOpenWeb.setOnClickListener {
            val intent = android.content.Intent(android.content.Intent.ACTION_VIEW).apply {
                data = android.net.Uri.parse("http://3.144.163.34/index.html")
            }
            startActivity(intent)
        }
    }

    private fun updateLocationInfo(locationInfo: TextView, loc: Location) {
        val speed = loc.speed
        val accelMagnitude = sqrt(accelValues[0]*accelValues[0] + accelValues[1]*accelValues[1] + accelValues[2]*accelValues[2])

        locationInfo.text = """
            📊 Datos Actuales:
            📍 Lat: ${"%.6f".format(loc.latitude)}
            📍 Lon: ${"%.6f".format(loc.longitude)}
            🏃 Velocidad: ${"%.2f".format(speed)} m/s (${"%.2f".format(speed * 3.6)} km/h)
            ⚡ Aceleración: ${"%.2f".format(accelMagnitude)} m/s²
            🎯 Precisión: ${"%.1f".format(loc.accuracy)} m
        """.trimIndent()
    }

    private fun sendLocation(loc: Location, userId: String) {
        // Calcular velocidad (m/s) y aceleración (aproximada)
        val speed = loc.speed   // velocidad actual en m/s
        val accelMagnitude = sqrt(accelValues[0]*accelValues[0] + accelValues[1]*accelValues[1] + accelValues[2]*accelValues[2])

        val message = "Velocidad: ${"%.2f".format(speed)} m/s (${("%.2f".format(speed * 3.6))} km/h)\nAceleración: ${"%.2f".format(accelMagnitude)} m/s²\nPrecisión: ${"%.1f".format(loc.accuracy)} m"

        val url = "$serverUrl?user=$userId&lat=${loc.latitude}&lon=${loc.longitude}&msg=${java.net.URLEncoder.encode(message, "UTF-8")}"
        val client = OkHttpClient()
        val request = Request.Builder().url(url).build()
        thread {
            try {
                val response = client.newCall(request).execute()
                println("Enviado: ${response.code}")
            } catch (e: IOException) {
                println("Error enviando: ${e.message}")
            }
        }

        lastLocation = loc
        lastSpeed = speed
    }

    private fun deleteUser(userId: String) {
        val url = "$serverUrl?user=$userId&delete=1"
        val client = OkHttpClient()
        val request = Request.Builder().url(url).build()
        thread {
            try {
                client.newCall(request).execute()
                println("Usuario $userId eliminado")
            } catch (e: IOException) {
                println("Error eliminando usuario: ${e.message}")
            }
        }
    }

    override fun onSensorChanged(event: android.hardware.SensorEvent?) {
        if(event?.sensor?.type == Sensor.TYPE_ACCELEROMETER){
            accelValues = event.values.clone()
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    override fun onDestroy() {
        super.onDestroy()
        sensorManager.unregisterListener(this)
    }
}