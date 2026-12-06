package org.vellam.android.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import org.vellam.android.core.Priority
import org.vellam.android.data.Level

private val Ink = Color(0xFF0B1F33)
private val Water = Color(0xFF1D6FB8)

fun levelColour(level: Level): Color = when (level) {
    Level.LOW -> Color(0xFF2E7D32)
    Level.WATCH -> Color(0xFFF9A825)
    Level.HIGH -> Color(0xFFEF6C00)
    Level.SEVERE -> Color(0xFFC62828)
}

fun priorityColour(priority: Priority): Color = when (priority) {
    Priority.P1 -> Color(0xFFB71C1C)
    Priority.P2 -> Color(0xFFE65100)
    Priority.P3 -> Color(0xFFF9A825)
    Priority.P4 -> Color(0xFF2E7D32)
}

@Composable
fun VellamTheme(content: @Composable () -> Unit) {
    val colours = if (isSystemInDarkTheme()) {
        darkColorScheme(primary = Color(0xFF8CC4F5), secondary = Color(0xFFB0C8DE))
    } else {
        lightColorScheme(primary = Water, secondary = Ink)
    }
    MaterialTheme(colorScheme = colours, content = content)
}
