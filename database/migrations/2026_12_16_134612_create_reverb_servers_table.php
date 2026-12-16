<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row per running reverb:start process, written by its heartbeat.
        Schema::create('reverb_servers', function (Blueprint $table) {
            $table->id();
            $table->string('host')->unique();
            $table->unsignedInteger('port');
            $table->string('scheme');
            $table->unsignedInteger('connections')->default(0);
            $table->unsignedBigInteger('memory')->default(0);
            $table->json('apps');
            $table->json('errors');
            $table->timestamp('started_at');
            $table->timestamp('last_seen_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reverb_servers');
    }
};
