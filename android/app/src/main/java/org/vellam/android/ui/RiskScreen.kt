package org.vellam.android.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.vellam.android.data.PlaceView
import java.text.DateFormat
import java.util.Date

@Composable
fun RiskScreen(state: PlaceState, onRefresh: () -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        when (state) {
            PlaceState.NeedsLocation -> Text("Allow location to see the flood outlook for where you are.")
            PlaceState.Loading -> Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            is PlaceState.Failed -> {
                Text(state.message)
                Button(onClick = onRefresh) { Text("Try again") }
            }
            is PlaceState.Ready -> Place(state, onRefresh)
        }
    }
}

@Composable
private fun Place(state: PlaceState.Ready, onRefresh: () -> Unit) {
    val view: PlaceView = state.view
    val assessment = view.assessment
    val context = LocalContext.current
    Card(shape = RoundedCornerShape(16.dp)) {
        Column(Modifier.fillMaxWidth().background(levelColour(assessment.level)).padding(20.dp)) {
            Text("Next 48 hours", color = Color.White)
            Text(assessment.level.name, style = MaterialTheme.typography.displaySmall, color = Color.White, fontWeight = FontWeight.Bold)
            Text(view.guidance.headline, color = Color.White)
        }
    }
    state.offlineSince?.let {
        Notice("No network. This is the answer saved on ${DateFormat.getDateTimeInstance().format(Date(it))}. Conditions may have changed.")
    }
    assessment.quality?.let { quality ->
        if (quality.forecast == "STALE") Notice("The weather service is down. This uses the forecast fetched at ${quality.forecastFetchedAt ?: "an earlier hour"}.")
        if (quality.missing.isNotEmpty()) Notice("Left out because a source failed: ${quality.missing.joinToString { it.lowercase().replace('_', ' ') }}.")
    }
    Text("Six-hour windows", fontWeight = FontWeight.SemiBold)
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        assessment.windows.forEach { window ->
            Column(
                Modifier.width(76.dp).background(levelColour(window.level).copy(alpha = 0.18f), RoundedCornerShape(10.dp)).padding(8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(window.start.substringAfter('T'), style = MaterialTheme.typography.labelSmall)
                Text(window.level.name, fontWeight = FontWeight.Bold, color = levelColour(window.level), style = MaterialTheme.typography.labelMedium)
                Text("${window.rainMm.toInt()} mm", style = MaterialTheme.typography.labelSmall)
            }
        }
    }
    assessment.outlook?.let { outlook ->
        Text(
            "Across ${outlook.members} forecast runs: ${(outlook.overall.HIGH * 100).toInt()}% reach HIGH, ${(outlook.overall.SEVERE * 100).toInt()}% reach SEVERE.",
        )
    }
    Text("What to do", fontWeight = FontWeight.SemiBold)
    view.guidance.actions.forEach { Text("• $it") }
    Text("Why", fontWeight = FontWeight.SemiBold)
    assessment.evidence.forEach { Text("• ${it.statement}", style = MaterialTheme.typography.bodySmall) }
    Text("Helplines", fontWeight = FontWeight.SemiBold)
    view.helplines.forEach { line ->
        OutlinedButton(onClick = { context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:${line.number}"))) }, modifier = Modifier.fillMaxWidth()) {
            Text("${line.number} · ${line.en}")
        }
    }
    Button(onClick = onRefresh, modifier = Modifier.fillMaxWidth()) { Text("Refresh") }
    Text(
        "Vellam's levels are explainable rules of thumb, not a flood model. Follow official warnings.",
        style = MaterialTheme.typography.bodySmall,
    )
}

@Composable
fun Notice(text: String) {
    Text(
        text,
        Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.tertiaryContainer, RoundedCornerShape(10.dp)).padding(12.dp),
        color = MaterialTheme.colorScheme.onTertiaryContainer,
    )
}
