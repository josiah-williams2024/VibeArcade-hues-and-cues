<?php

use Illuminate\Support\Facades\Route;

Route::inertia('/', 'Game')->name('home');
Route::inertia('/board-preview', 'BoardPreview')->name('board.preview');
