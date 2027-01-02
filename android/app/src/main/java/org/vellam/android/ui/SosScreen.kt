package org.vellam.android.ui

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.core.content.IntentCompat
import org.vellam.android.data.SosRepository
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.vellam.android.core.SosDepth
import org.vellam.android.core.SosFacts
import org.vellam.android.core.triage
import org.vellam.android.data.LocalSos
import org.vellam.android.data.SendOutcome

/**
 * The SOS form asks for facts, never for a priority; the priority it shows is computed from
 * them, the same way the server computes it for rescuers.
 */
@Composable
fun SosScreen(state: UiState, vm: AppViewModel) {
    val activity = LocalContext.current
    val facts = state.form
    val result = triage(facts)
    val problem = facts.problem()
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Request rescue", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        OutlinedButton(onClick = { activity.startActivity(Intent(activity, RelayActivity::class.java)) }) {
            Text("Offline relay drill · Wi-Fi or Bluetooth")
        }
        Text("If you can call 112, call. This sends your location and situation to rescue teams in your area.")

        Text("How deep is the water where you are?", fontWeight = FontWeight.SemiBold)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            SosDepth.entries.forEach { depth ->
                FilterChip(selected = facts.depth == depth, onClick = { vm.updateForm { it.copy(depth = depth) } }, label = { Text(depth.label) })
            }
        }
        Counter("People here, including you", facts.people, 1) { n -> vm.updateForm { it.copy(people = n) } }
        // Adding a child, elderly or disabled person raises the head count to them plus the sender.
        Counter("Children", facts.children, 0) { n -> vm.updateForm { withPeople(it.copy(children = n)) } }
        Counter("Elderly", facts.elderly, 0) { n -> vm.updateForm { withPeople(it.copy(elderly = n)) } }
        Counter("Disabled or bedridden", facts.disabled, 0) { n -> vm.updateForm { withPeople(it.copy(disabled = n)) } }
        Toggle("Water is still rising", facts.rising) { v -> vm.updateForm { it.copy(rising = v) } }
        Toggle("We can move to a higher floor or roof", facts.canMoveUp) { v -> vm.updateForm { it.copy(canMoveUp = v) } }
        Toggle("Someone needs urgent medical care, oxygen, dialysis, or is pregnant", facts.medical) { v -> vm.updateForm { it.copy(medical = v) } }
        Toggle("Someone is injured", facts.injured) { v -> vm.updateForm { it.copy(injured = v) } }

        Card(shape = RoundedCornerShape(14.dp)) {
            Column(Modifier.fillMaxWidth().background(priorityColour(result.priority)).padding(16.dp)) {
                Text("${result.priority.name} · ${result.priority.label}", color = Color.White, fontWeight = FontWeight.Bold)
                Text(result.reasons.joinToString("  "), color = Color.White, style = MaterialTheme.typography.bodySmall)
            }
        }
        problem?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        Button(
            onClick = { vm.sendSos() },
            enabled = problem == null && !state.sending,
            modifier = Modifier.fillMaxWidth().height(56.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB71C1C)),
        ) { Text(if (state.sending) "Sending…" else "Send SOS", fontWeight = FontWeight.Bold) }

        state.lastOutcome?.let { Outcome(it, vm) }

        if (state.requests.isNotEmpty()) {
            Text("Your requests", fontWeight = FontWeight.SemiBold)
            state.requests.forEach { RequestRow(it, vm) }
        }
    }
}

private fun withPeople(facts: SosFacts): SosFacts = facts.copy(people = maxOf(facts.people, facts.vulnerable + 1))

@Composable
private fun Outcome(outcome: SendOutcome, vm: AppViewModel) {
    when (outcome) {
        is SendOutcome.Delivered -> Notice("Sent. Rescue teams can see your request (${outcome.request.receipt?.priority ?: ""}). Keep your phone on and save battery.")
        is SendOutcome.Refused -> Notice(outcome.message)
        is SendOutcome.Queued -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Notice("No data connection. Your request is saved and will send by itself when a network returns. Send it now another way: by SMS, which often works when data does not, or over the LoRa mesh if you have a Meshtastic radio.")
            SmsActions(outcome.request, vm)
        }
    }
}

@Composable
private fun SmsActions(request: LocalSos, vm: AppViewModel) {
    val context = LocalContext.current
    val intent = vm.smsIntent(request)
    val code = vm.smsCode(request)
    Text(code, fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.bodySmall)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (intent != null) Button(onClick = { context.startActivity(intent) }) { Text("Send by SMS") }
        OutlinedButton(onClick = {
            val mesh = vm.meshIntent(request)
            try {
                context.startActivity(mesh)
            } catch (_: ActivityNotFoundException) {
                IntentCompat.getParcelableExtra(mesh, SosRepository.FALLBACK, Intent::class.java)?.let(context::startActivity)
            }
        }) { Text("Send over LoRa mesh") }
        OutlinedButton(onClick = {
            (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Vellam SOS", code))
        }) { Text("Copy code") }
    }
}

@Composable
private fun RequestRow(request: LocalSos, vm: AppViewModel) {
    val receipt = request.receipt
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                if (receipt == null) "Waiting to send · ${triage(request.facts).priority.name}" else "${receipt.priority} · ${receipt.status.replace('_', ' ')}",
                fontWeight = FontWeight.SemiBold,
            )
            receipt?.note?.let { Text("Rescue team: $it") }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (!request.delivered) {
                    OutlinedButton(onClick = { vm.retryQueued(request) }) { Text("Retry now") }
                } else if (receipt?.status !in setOf("RESCUED", "CLOSED")) {
                    OutlinedButton(onClick = { vm.refreshRequest(request) }) { Text("Check status") }
                    OutlinedButton(onClick = { vm.cancelRequest(request) }) { Text("We are safe") }
                }
            }
            if (!request.delivered) SmsActions(request, vm)
        }
    }
}

@Composable
private fun Counter(label: String, value: Int, min: Int, onChange: (Int) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, Modifier.weight(1f))
        OutlinedButton(onClick = { if (value > min) onChange(value - 1) }) { Text("−") }
        Text(value.toString(), Modifier.padding(horizontal = 12.dp), fontWeight = FontWeight.Bold)
        OutlinedButton(onClick = { onChange(value + 1) }) { Text("+") }
    }
}

@Composable
private fun Toggle(label: String, value: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f))
        Switch(checked = value, onCheckedChange = onChange)
    }
}
