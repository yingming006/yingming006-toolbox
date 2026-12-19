<script setup>
import { useToast } from '../composables/useToast.js';

const { toasts } = useToast();
</script>

<template>
    <TransitionGroup name="toast" tag="div" class="toast-stack" aria-live="polite" aria-atomic="false">
        <div
            v-for="(item, index) in toasts"
            :key="item.id"
            class="toast-item"
            :style="{ '--toast-index': index }"
        >
            {{ item.message }}
        </div>
    </TransitionGroup>
</template>
