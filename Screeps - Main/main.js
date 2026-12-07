var spawner = require('spawner');
var planner = require('planner');
var towers = require('towers');
var defence = require('defence');
var expansion = require('expansion');
var status = require('status');

var roles = {
    all_rounder: require('all_rounder'),
    harvester: require('harvester'),
    carrier: require('carrier'),
    upgrader: require('upgrader'),
    builder: require('builder'),
    repairer: require('repairer'),
    soldier: require('soldier'),
    healer: require('healer'),
    scout: require('scout'),
    entourage: require('entourage')
};

spawner.validate_levels();

global.cpu_profile = global.cpu_profile || {};

function record_cpu(name, used){
    var previous = global.cpu_profile[name];
    global.cpu_profile[name] = previous === undefined ? used : previous * 0.9 + used * 0.1;
}

function section(name, work){
    var started = Game.cpu.getUsed();
    try { work(); } catch(error){ console.log(name, 'error:', error.stack); }
    record_cpu(name, Game.cpu.getUsed() - started);
}

module.exports.loop = function(){
    var all_spawns = _.values(Game.spawns);
    if(all_spawns.length == 0) return;

    if(!Memory.main_room){
        Memory.main_room = (Game.spawns['Hub'] || all_spawns[0]).room.name;
    }
    var hub = _.find(all_spawns, (spawn) => spawn.room.name == Memory.main_room) || all_spawns[0];

    section('defence', function(){
        for(var room_name in Game.rooms){
            defence.run(Game.rooms[room_name]);
        }
    });

    section('spawner', function(){
        for(var i = 0; i < all_spawns.length; i++){
            spawner.tick(all_spawns[i]);
        }
    });

    section('planner', function(){
        for(var i = 0; i < all_spawns.length; i++){
            planner.run(all_spawns[i]);
        }
    });

    section('towers', function(){ towers.run_all(); });
    section('expansion', function(){ expansion.run(hub); });

    var cpu_by_role = {};
    for(var creep_name in Game.creeps){
        var creep = Game.creeps[creep_name];
        var role = roles[creep.memory.role];

        if(!role || creep.spawning) continue;

        var started = Game.cpu.getUsed();
        try { role.run(creep); }
        catch(error){ console.log('creep error', creep_name, creep.memory.role, error.stack); }

        cpu_by_role[creep.memory.role] = (cpu_by_role[creep.memory.role] || 0) + Game.cpu.getUsed() - started;
    }
    for(var role_name in cpu_by_role){
        record_cpu('creeps:' + role_name, cpu_by_role[role_name]);
    }

    section('status', function(){
        status.record(hub);
        status.report(hub);
    });

    if(Game.cpu.generatePixel && Game.cpu.bucket >= 10000){
        Game.cpu.generatePixel();
    }
};