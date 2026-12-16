<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Per app, per server, per minute; written only for minutes with activity.
        Schema::create('app_metrics', function (Blueprint $table) {
            $table->id();
            $table->string('app_id');
            $table->string('server');
            $table->timestamp('minute');
            $table->unsignedInteger('connections')->default(0);
            $table->unsignedInteger('messages_in')->default(0);
            $table->unsignedInteger('messages_out')->default(0);
            $table->unsignedInteger('errors')->default(0);

            $table->index(['app_id', 'minute']);
            $table->index('minute');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('app_metrics');
    }
};
