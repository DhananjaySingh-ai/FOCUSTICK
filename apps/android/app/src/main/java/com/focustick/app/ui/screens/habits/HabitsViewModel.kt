package com.focustick.app.ui.screens.habits

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.focustick.app.data.repository.HabitRepository
import com.focustick.app.domain.HabitWithStats
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class HabitsViewModel(private val habitRepository: HabitRepository) : ViewModel() {
    val habits: StateFlow<List<HabitWithStats>> = habitRepository.habitsWithStats
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    fun addHabit(name: String) {
        if (name.isBlank()) return
        viewModelScope.launch { habitRepository.addHabit(name) }
    }

    fun toggleToday(habitWithStats: HabitWithStats) {
        viewModelScope.launch {
            val delta = if (habitWithStats.completedToday) -1 else 1
            habitRepository.adjustCheckIn(habitWithStats.habit.id, delta = delta)
        }
    }

    fun deleteHabit(id: String) {
        viewModelScope.launch { habitRepository.deleteHabit(id) }
    }

    companion object {
        fun factory(habitRepository: HabitRepository): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    return HabitsViewModel(habitRepository) as T
                }
            }
    }
}
