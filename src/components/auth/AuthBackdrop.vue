<template>
  <div
    class="auth-backdrop"
    aria-hidden="true"
  >
    <span class="auth-backdrop__field auth-backdrop__field--warm" />
    <span class="auth-backdrop__field auth-backdrop__field--clay" />
    <span class="auth-backdrop__field auth-backdrop__field--rose" />
    <span class="auth-backdrop__field auth-backdrop__field--sage" />
  </div>
</template>

<style scoped>
.auth-backdrop {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}

.auth-backdrop__field {
  position: absolute;
  border-radius: 50%;
  filter: blur(40px);
  backface-visibility: hidden;
  will-change: transform;
  animation-timing-function: cubic-bezier(0.37, 0, 0.63, 1);
  animation-iteration-count: infinite;
  animation-direction: alternate;
}

/* «Заметно»: период 17.7–23.9 c, размах ×1.35 от базового */
.auth-backdrop__field--warm {
  width: 54vw;
  height: 26vw;
  right: -18vw;
  top: -12vh;
  background: radial-gradient(
    closest-side,
    hsl(35 92% 60% / 0.8) 0%,
    hsl(35 92% 60% / 0.34) 46%,
    hsl(35 92% 60% / 0) 78%
  );
  animation-name: auth-drift-warm;
  animation-duration: 17.7s;
}

.auth-backdrop__field--clay {
  width: 50vw;
  height: 22vw;
  right: -14vw;
  top: 24vh;
  background: radial-gradient(
    closest-side,
    hsl(14 80% 52% / 0.74) 0%,
    hsl(14 80% 52% / 0.31) 46%,
    hsl(14 80% 52% / 0) 78%
  );
  animation-name: auth-drift-clay;
  animation-duration: 21.8s;
}

.auth-backdrop__field--rose {
  width: 44vw;
  height: 20vw;
  right: -10vw;
  top: 56vh;
  background: radial-gradient(
    closest-side,
    hsl(342 48% 56% / 0.54) 0%,
    hsl(342 48% 56% / 0.23) 46%,
    hsl(342 48% 56% / 0) 78%
  );
  animation-name: auth-drift-rose;
  animation-duration: 19.8s;
}

.auth-backdrop__field--sage {
  width: 32vw;
  height: 14vw;
  right: 8vw;
  top: 40vh;
  background: radial-gradient(
    closest-side,
    hsl(150 32% 50% / 0.36) 0%,
    hsl(150 32% 50% / 0.15) 46%,
    hsl(150 32% 50% / 0) 78%
  );
  animation-name: auth-drift-sage;
  animation-duration: 23.9s;
}

@keyframes auth-drift-warm {
  from {
    transform: rotate(-16deg) translate3d(0, 0, 0) scale(1);
  }
  to {
    transform: rotate(-10deg) translate3d(-10.8vw, 6.75vh, 0) scale(1.12);
  }
}

@keyframes auth-drift-clay {
  from {
    transform: rotate(-13deg) translate3d(0, 0, 0) scale(1.05);
  }
  to {
    transform: rotate(-18deg) translate3d(8.1vw, -9.45vh, 0) scale(0.94);
  }
}

@keyframes auth-drift-rose {
  from {
    transform: rotate(-19deg) translate3d(0, 0, 0) scale(0.96);
  }
  to {
    transform: rotate(-13deg) translate3d(-12.15vw, -8.1vh, 0) scale(1.1);
  }
}

@keyframes auth-drift-sage {
  from {
    transform: rotate(-14deg) translate3d(0, 0, 0) scale(1.02);
  }
  to {
    transform: rotate(-8deg) translate3d(9.45vw, 8.1vh, 0) scale(0.9);
  }
}

/* Тёмная поверхность гасит альфу: без screen пятна выглядят грязью */
:global(html.dark) .auth-backdrop__field {
  mix-blend-mode: screen;
}

:global(html.dark) .auth-backdrop__field--warm {
  background: radial-gradient(
    closest-side,
    hsl(36 94% 62% / 0.4) 0%,
    hsl(36 94% 62% / 0.17) 46%,
    hsl(36 94% 62% / 0) 78%
  );
}

:global(html.dark) .auth-backdrop__field--clay {
  background: radial-gradient(
    closest-side,
    hsl(14 88% 60% / 0.44) 0%,
    hsl(14 88% 60% / 0.18) 46%,
    hsl(14 88% 60% / 0) 78%
  );
}

:global(html.dark) .auth-backdrop__field--rose {
  background: radial-gradient(
    closest-side,
    hsl(342 56% 58% / 0.3) 0%,
    hsl(342 56% 58% / 0.13) 46%,
    hsl(342 56% 58% / 0) 78%
  );
}

:global(html.dark) .auth-backdrop__field--sage {
  background: radial-gradient(
    closest-side,
    hsl(150 36% 48% / 0.2) 0%,
    hsl(150 36% 48% / 0.09) 46%,
    hsl(150 36% 48% / 0) 78%
  );
}

/* На телефоне карточка занимает почти весь экран:
   цвет держим у верхнего и нижнего края, середину оставляем чистой */
@media (max-width: 640px) {
  .auth-backdrop {
    -webkit-mask-image: linear-gradient(180deg, #000 0 12%, transparent 24% 80%, #000 92% 100%);
    mask-image: linear-gradient(180deg, #000 0 12%, transparent 24% 80%, #000 92% 100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .auth-backdrop__field {
    animation: none;
  }
}
</style>
