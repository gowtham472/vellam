package org.vellam.android.ui

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.bluetooth.*
import android.bluetooth.le.*
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.net.toUri
import android.os.*
import android.text.InputFilter
import android.widget.*
import java.util.UUID

/** Foreground drill only. No location, cloud submission or automatic resend. */
@Suppress("DEPRECATION")
@SuppressLint("MissingPermission", "SetTextI18n")
class RelayActivity : Activity() {
    private val serviceId = UUID.fromString("8a781640-96b8-43c6-9c84-731e9402b310")
    private val charId = UUID.fromString("8a781641-96b8-43c6-9c84-731e9402b310")
    private val replyId = UUID.fromString("8a781642-96b8-43c6-9c84-731e9402b310")
    private val permissions = if (Build.VERSION.SDK_INT >= 31)
        arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
    else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
    private val ui = Handler(Looper.getMainLooper())
    private lateinit var code: EditText
    private lateinit var status: TextView
    private lateinit var send: Button
    private lateinit var check: Button
    private var scanner: BluetoothLeScanner? = null
    private var scan: ScanCallback? = null
    private var link: BluetoothGatt? = null
    private var characteristic: BluetoothGattCharacteristic? = null
    private var nonce = ""
    private var ticket = ""
    private var next = "Q"
    private var last = ""
    private val timeout = Runnable { stop("No response. Check the same ticket again.") }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (24 * resources.displayMetrics.density).toInt()
            setPadding(pad, 3 * pad, pad, 2 * pad)
        }
        fun label(value: String, size: Float) = TextView(this).apply {
            text = value
            textSize = size
            column.addView(this)
        }
        fun button(value: String, action: () -> Unit) = Button(this).apply {
            text = value
            setOnClickListener { action() }
            column.addView(this)
        }
        label("Offline relay drill", 26f)
        label("Fictional cases only. This cannot summon rescue. Join VELLAM-DRILL and stay connected without internet.", 16f)
        button("Open Wi-Fi page") {
            runCatching { startActivity(Intent(Intent.ACTION_VIEW, "http://192.168.4.1/".toUri())) }
                .onFailure { status.text = "Open http://192.168.4.1/ in a browser." }
        }
        label("Bluetooth fallback", 21f)
        label("Switch the relay to BLE mode. Enter the same private ticket. Keep this screen open for updates.", 16f)
        code = EditText(this).apply {
            hint = "12-character ticket"
            filters = arrayOf(InputFilter.AllCaps(), InputFilter.LengthFilter(12))
            isSingleLine = true
            isSaveEnabled = false
            column.addView(this)
        }
        check = button("Check via Bluetooth") { begin("Q") }
        send = button("Send practice SOS via Bluetooth") { begin("S") }
        button("Disconnect") { stop("Disconnected. Check again to refresh.") }
        status = label("No request checked", 18f)
        status.accessibilityLiveRegion = android.view.View.ACCESSIBILITY_LIVE_REGION_POLITE
        setContentView(ScrollView(this).apply { addView(column) })
    }

    private fun stop(reason: String) {
        ui.removeCallbacksAndMessages(null)
        scan?.let { runCatching { scanner?.stopScan(it) } }
        scan = null
        link?.let { runCatching { it.close() } }
        link = null
        characteristic = null
        code.isEnabled = true
        check.isEnabled = true
        send.isEnabled = true
        status.text = listOf(last, reason).filter { it.isNotBlank() }.joinToString("\n")
    }

    private fun begin(action: String) {
        last = ""
        ticket = code.text.toString()
        if (!ticket.matches(Regex("[A-F0-9]{12}"))) return stop("Check your private ticket.")
        if (permissions.any { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }) {
            requestPermissions(permissions, 1)
            return stop("Allow Bluetooth access, then tap Send or Check again.")
        }
        val adapter = getSystemService(BluetoothManager::class.java)?.adapter
        val reader = adapter?.bluetoothLeScanner ?: return stop("Enable Bluetooth on a BLE-capable phone.")
        next = action
        send.isEnabled = false
        check.isEnabled = false
        code.isEnabled = false
        status.text = "Looking for the relay. Ward unconfirmed."
        scanner = reader
        val callback = object : ScanCallback() {
            override fun onScanFailed(errorCode: Int) {
                if (scan === this) stop("Scan failed. Check Bluetooth permissions.")
            }
            override fun onScanResult(callbackType: Int, result: ScanResult) {
                if (scan !== this) return
                scan = null
                reader.stopScan(this)
                link = result.device.connectGatt(this@RelayActivity, false, events, BluetoothDevice.TRANSPORT_LE)
            }
        }
        scan = callback
        ui.postDelayed(timeout, 18000)
        val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(serviceId)).build()
        runCatching { reader.startScan(listOf(filter), ScanSettings.Builder().build(), callback) }
            .onFailure { stop("Unable to scan. Check permissions and Bluetooth.") }
    }

    private fun exchange(g: BluetoothGatt) {
        val c = characteristic ?: return stop("Missing relay characteristic.")
        nonce = UUID.randomUUID().toString().take(6)
        c.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
        c.value = (next + ticket + nonce).toByteArray()
        ui.removeCallbacks(timeout)
        ui.postDelayed(timeout, 8000)
        if (!g.writeCharacteristic(c)) stop("Write failed. Check the same ticket.")
    }

    private fun read(g: BluetoothGatt) {
        ui.postDelayed({
            if (link !== g) return@postDelayed
            val reply = g.getService(serviceId)?.getCharacteristic(replyId)
            if (reply == null || !g.readCharacteristic(reply)) stop("Read failed. Check again.")
        }, 200)
    }

    private val events = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
            ui.post {
                if (link === g && (status != 0 || newState != BluetoothProfile.STATE_CONNECTED || !g.discoverServices()))
                    stop("Link lost. Current delivery unconfirmed.")
            }
        }
        override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
            ui.post {
                if (link !== g) return@post
                characteristic = g.getService(serviceId)?.getCharacteristic(charId)
                if (status == 0) exchange(g) else stop("Relay unavailable.")
            }
        }
        override fun onCharacteristicWrite(g: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) {
            ui.post {
                if (link === g) {
                    if (status == 0) read(g) else stop("Send unconfirmed. Check the same ticket.")
                }
            }
        }
        override fun onCharacteristicRead(g: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) {
            handleReply(g, status, c.value?.decodeToString().orEmpty())
        }
        override fun onCharacteristicRead(g: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray, status: Int) {
            handleReply(g, status, value.decodeToString())
        }
        private fun handleReply(g: BluetoothGatt, status: Int, reply: String) {
            ui.post {
                if (link !== g) return@post
                if (status != 0 || reply == "INVALID") return@post stop("Check the relay and ticket.")
                val result = relayReply(reply, nonce) ?: return@post read(g)
                ui.removeCallbacks(timeout)
                last = result.display
                if (result.idle) return@post stop("Send to start the drill.")
                this@RelayActivity.status.text = last
                next = result.next
                ui.postDelayed({ if (link === g) exchange(g) }, 3000)
            }
        }
    }

    override fun onStop() {
        stop("Polling stopped. Check again to reconnect.")
        super.onStop()
    }
}
