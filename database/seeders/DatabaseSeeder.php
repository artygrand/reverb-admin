<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seeds nothing: infra runs `migrate --seed` on the first deploy, and the
     * only user is the master account set by `php artisan admin:install`.
     */
    public function run(): void {}
}
