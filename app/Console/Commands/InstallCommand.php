<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

use function Laravel\Prompts\password;
use function Laravel\Prompts\text;

#[Signature('admin:install {--email= : The master login} {--password= : The master password}')]
#[Description('Set the master login and password of the admin panel (the only user)')]
class InstallCommand extends Command
{
    public function handle(): int
    {
        $data = [
            'email' => $this->option('email') ?? text('Master login (email)', required: true),
            'password' => $this->option('password') ?? password('Master password', required: true),
        ];

        $validator = Validator::make($data, ['email' => 'required|email', 'password' => 'required|min:8']);

        if ($validator->fails()) {
            $this->components->error($validator->errors()->first());

            return self::FAILURE;
        }

        // One master account: replace whatever was there
        User::query()->delete();
        $user = new User(['name' => 'Admin', 'email' => $data['email'], 'password' => $data['password']]);
        $user->email_verified_at = now();
        $user->save();

        $this->components->info("Master login set: {$data['email']}");

        return self::SUCCESS;
    }
}
