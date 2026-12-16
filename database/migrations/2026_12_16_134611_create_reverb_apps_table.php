<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reverb_apps', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->string('key')->unique();
            $table->string('secret');
            $table->json('allowed_origins');
            $table->unsignedInteger('ping_interval')->default(60);
            $table->unsignedInteger('activity_timeout')->default(30);
            $table->unsignedInteger('max_message_size')->default(10_000);
            $table->unsignedInteger('max_connections')->nullable();
            $table->string('accept_client_events_from')->default('members');
            $table->json('rate_limiting')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reverb_apps');
    }
};
