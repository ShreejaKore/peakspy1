import React from 'react';
import HamsterMascot from './HamsterMascot';

export default function FluentMascot({ size = 88, speaking = false, listening = false, paused = false }) {
  const state = paused || listening ? 'listening' : speaking ? 'speaking' : 'idle';
  return <HamsterMascot size={size} state={state} />;
}
